import type {
  AvatarIconId,
  CityDeletionRequest,
  CitySummary,
  DeletionNotification,
  GameMode,
  PendingMutationAction,
  PersistentCitySession,
  PlayerProfile,
  SoloDeleteChallenge,
} from '../game/types';

export interface ServerHealthStatus {
  ok: boolean;
  supabaseClientConfigured: boolean;
  supabaseAdminConfigured: boolean;
  serverTime: string;
}

export class CityApiError extends Error {
  public readonly status: number;
  public readonly isNetworkError: boolean;
  public readonly isConflict: boolean;
  public readonly latestSession?: PersistentCitySession;

  constructor(
    message: string,
    opts?: {
      status?: number;
      isNetworkError?: boolean;
      isConflict?: boolean;
      latestSession?: PersistentCitySession;
    }
  ) {
    super(message);
    this.status = opts?.status ?? 0;
    this.isNetworkError = Boolean(opts?.isNetworkError);
    this.isConflict = Boolean(opts?.isConflict);
    this.latestSession = opts?.latestSession;
  }
}

async function apiRequest<T>(
  path: string,
  token: string | null,
  init?: RequestInit
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        ...headers,
        ...(init?.headers as Record<string, string> | undefined),
      },
    });
  } catch {
    throw new CityApiError(
      'Network connection lost. Changes could not be saved to the server.',
      { status: 0, isNetworkError: true }
    );
  }

  let data: Record<string, unknown> = {};
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    data = {};
  }

  if (!response.ok) {
    throw new CityApiError(
      (data.error as string) || `Server error (${response.status})`,
      {
        status: response.status,
        isConflict: response.status === 409 && Boolean(data.conflict),
        latestSession: data.session as PersistentCitySession | undefined,
      }
    );
  }

  return data as T;
}

export async function fetchServerHealth(): Promise<ServerHealthStatus> {
  return apiRequest<ServerHealthStatus>('/api/health', null, {
    method: 'GET',
  });
}

export async function syncPlayerProfile(
  token: string,
  opts?: {
    displayName?: string;
    avatarColor?: string;
    avatarIcon?: AvatarIconId;
    isOnline?: boolean;
  }
): Promise<PlayerProfile> {
  const res = await apiRequest<{ profile: PlayerProfile }>(
    '/api/profile/sync',
    token,
    {
      method: 'POST',
      body: JSON.stringify(opts || {}),
    }
  );
  return res.profile;
}

export async function listMyCities(token: string): Promise<CitySummary[]> {
  const res = await apiRequest<{ cities: CitySummary[] }>('/api/cities', token, {
    method: 'GET',
  });
  return res.cities;
}

export async function createSharedCity(
  token: string,
  name: string,
  gameMode: GameMode = 'multiplayer'
): Promise<PersistentCitySession> {
  const res = await apiRequest<{ session: PersistentCitySession }>(
    '/api/cities',
    token,
    {
      method: 'POST',
      body: JSON.stringify({ name, gameMode }),
    }
  );
  return res.session;
}

export async function joinSharedCity(
  token: string,
  inviteCode: string
): Promise<PersistentCitySession> {
  const res = await apiRequest<{ session: PersistentCitySession }>(
    '/api/cities/join',
    token,
    {
      method: 'POST',
      body: JSON.stringify({ inviteCode }),
    }
  );
  return res.session;
}

export async function loadSharedCity(
  token: string,
  cityId: string
): Promise<PersistentCitySession> {
  const res = await apiRequest<{ session: PersistentCitySession }>(
    `/api/cities/${encodeURIComponent(cityId)}`,
    token,
    { method: 'GET' }
  );
  return res.session;
}

export async function trackCityPlayTime(
  token: string,
  cityId: string,
  secondsDelta: number
): Promise<{ playTimeSeconds: number; totalPlayTimeSeconds: number }> {
  return apiRequest<{ playTimeSeconds: number; totalPlayTimeSeconds: number }>(
    `/api/cities/${encodeURIComponent(cityId)}/playtime`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ secondsDelta }),
    }
  );
}

export async function leaveSharedCity(
  token: string,
  cityId: string,
  permanent: boolean
): Promise<void> {
  await apiRequest<{ ok: boolean }>(
    `/api/cities/${encodeURIComponent(cityId)}/leave`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ permanent }),
    }
  );
}

export async function mutateSharedCity(
  token: string,
  cityId: string,
  expectedVersion: number,
  action: PendingMutationAction
): Promise<PersistentCitySession> {
  const res = await apiRequest<{ session: PersistentCitySession }>(
    `/api/cities/${encodeURIComponent(cityId)}/mutate`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ expectedVersion, action }),
    }
  );
  return res.session;
}

// ---------- Stage 2.5 Deletion APIs ----------

export async function requestSoloWorldDeletion(
  token: string,
  cityId: string
): Promise<SoloDeleteChallenge> {
  const res = await apiRequest<{ challenge: SoloDeleteChallenge }>(
    `/api/cities/${encodeURIComponent(cityId)}/delete/solo/request`,
    token,
    { method: 'POST', body: JSON.stringify({}) }
  );
  return res.challenge;
}

export async function verifySoloWorldDeletionCode(
  token: string,
  cityId: string,
  challengeId: string,
  code: string
): Promise<{ verified: boolean; challengeId: string }> {
  return apiRequest<{ verified: boolean; challengeId: string }>(
    `/api/cities/${encodeURIComponent(cityId)}/delete/solo/verify`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ challengeId, code }),
    }
  );
}

export async function confirmSoloWorldDeletion(
  token: string,
  cityId: string,
  challengeId: string,
  code: string
): Promise<{ ok: boolean; deletedCityId: string }> {
  return apiRequest<{ ok: boolean; deletedCityId: string }>(
    `/api/cities/${encodeURIComponent(cityId)}/delete/solo/confirm`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ challengeId, code }),
    }
  );
}

export async function fetchPendingDeletions(token: string): Promise<{
  requests: CityDeletionRequest[];
  notifications: DeletionNotification[];
}> {
  return apiRequest<{
    requests: CityDeletionRequest[];
    notifications: DeletionNotification[];
  }>('/api/deletions/pending', token, { method: 'GET' });
}

export async function markDeletionNoticeRead(
  token: string,
  noticeId: string
): Promise<void> {
  await apiRequest<{ ok: boolean }>(
    `/api/deletions/notices/${encodeURIComponent(noticeId)}/read`,
    token,
    { method: 'POST', body: JSON.stringify({}) }
  );
}

export async function requestMultiplayerWorldDeletion(
  token: string,
  cityId: string
): Promise<CityDeletionRequest> {
  const res = await apiRequest<{ request: CityDeletionRequest }>(
    `/api/cities/${encodeURIComponent(cityId)}/delete/multiplayer/request`,
    token,
    { method: 'POST', body: JSON.stringify({}) }
  );
  return res.request;
}

export async function respondMultiplayerWorldDeletion(
  token: string,
  cityId: string,
  requestId: string,
  decision: 'approved' | 'rejected'
): Promise<{
  ok: boolean;
  status: 'pending' | 'rejected' | 'completed';
  deletedCityId: string | null;
}> {
  return apiRequest<{
    ok: boolean;
    status: 'pending' | 'rejected' | 'completed';
    deletedCityId: string | null;
  }>(
    `/api/cities/${encodeURIComponent(cityId)}/delete/multiplayer/respond`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ requestId, decision }),
    }
  );
}

export async function cancelMultiplayerWorldDeletion(
  token: string,
  cityId: string,
  requestId: string
): Promise<void> {
  await apiRequest<{ ok: boolean }>(
    `/api/cities/${encodeURIComponent(cityId)}/delete/multiplayer/cancel`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ requestId }),
    }
  );
}
