import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AuthScreen } from './components/AuthScreen';
import { CityViewport } from './components/CityViewport';
import { ExitConfirmModal } from './components/ExitConfirmModal';
import { GameHUD } from './components/GameHUD';
import { HomePage } from './components/HomePage';
import { MultiplayerModal } from './components/MultiplayerModal';
import { MyWorldsScreen } from './components/MyWorldsScreen';
import { ProfileScreen } from './components/ProfileScreen';
import { SettingsScreen } from './components/SettingsScreen';
import { gameAudio } from './game/audio';
import {
  formatRupees,
  LAND_EXPANSION_TIERS,
  STRUCTURE_CATALOG,
} from './game/catalog';
import {
  loadUserSettings,
  saveUserSettings,
} from './game/settings';
import type {
  ActiveTool,
  AvatarIconId,
  BuildCategory,
  CameraPreset,
  CityDeletionRequest,
  CityMemberInfo,
  CitySummary,
  CityWorldState,
  DeletionNotification,
  GameMode,
  PendingMutationAction,
  PersistentCitySession,
  PlayerProfile,
  SaveSyncStatus,
  ToastNotice,
  UserSettings,
  WeatherType,
} from './game/types';
import {
  applyMutationActionToWorld,
  applyMutationQueueToWorld,
  canPlaceStructure,
  createInitialCityState,
  makeStructureId,
  placeStructureInState,
  removeStructureInState,
} from './game/worldState';
import {
  cancelMultiplayerWorldDeletion,
  CityApiError,
  confirmSoloWorldDeletion,
  createSharedCity,
  fetchPendingDeletions,
  fetchServerHealth,
  joinSharedCity,
  leaveSharedCity,
  listMyCities,
  loadSharedCity,
  markDeletionNoticeRead,
  mutateSharedCity,
  requestMultiplayerWorldDeletion,
  requestSoloWorldDeletion,
  respondMultiplayerWorldDeletion,
  type ServerHealthStatus,
  syncPlayerProfile,
  trackCityPlayTime,
  verifySoloWorldDeletionCode,
} from './services/cityApi';
import {
  isSupabaseBrowserConfigured,
  supabase,
} from './services/supabaseClient';

const LAST_CITY_KEY = 'dream_city_last_city_id';
const PENDING_QUEUE_PREFIX = 'dream_city_pending_ops_';

type AppScreen =
  | 'boot'
  | 'auth'
  | 'home'
  | 'worlds'
  | 'settings'
  | 'profile'
  | 'playing';

function makeOpId(): string {
  return `op_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  // Stage 2.5 App Navigation & User Preferences
  const [screen, setScreen] = useState<AppScreen>(() =>
    isSupabaseBrowserConfigured ? 'boot' : 'auth'
  );
  const [userSettings, setUserSettings] = useState<UserSettings>(() =>
    loadUserSettings()
  );
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [exitedScreen, setExitedScreen] = useState(false);
  const [savingBeforeExit, setSavingBeforeExit] = useState(false);

  // Stage 1 Core 3D City State
  const [worldState, setWorldState] = useState<CityWorldState>(() =>
    createInitialCityState()
  );
  const [activeCategory, setActiveCategory] = useState<BuildCategory>('roads');
  const [activeTool, setActiveTool] = useState<ActiveTool>({
    mode: 'build',
    kind: 'road_street',
  });
  const [buildRotation, setBuildRotation] = useState<0 | 1 | 2 | 3>(0);
  const [selectedStructureId, setSelectedStructureId] = useState<string | null>(
    null
  );
  const [hoverInfo, setHoverInfo] = useState<{
    gx: number;
    gz: number;
    valid: boolean;
    reason?: string;
  } | null>(null);
  const [cameraRequest, setCameraRequest] = useState<{
    preset: CameraPreset;
    seq: number;
  } | null>(null);
  const [economyRunning, setEconomyRunning] = useState(true);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  // Stage 2 & 2.5 Auth, Persistence, Worlds & Deletion State
  const [serverHealth, setServerHealth] = useState<ServerHealthStatus | null>(
    null
  );
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [myCities, setMyCities] = useState<CitySummary[]>([]);
  const [activeCity, setActiveCity] = useState<PersistentCitySession | null>(
    null
  );
  const [pendingDeletions, setPendingDeletions] = useState<
    CityDeletionRequest[]
  >([]);
  const [deletionNotifications, setDeletionNotifications] = useState<
    DeletionNotification[]
  >([]);
  const [onlineMemberIds, setOnlineMemberIds] = useState<Set<string>>(
    new Set()
  );
  const [saveStatus, setSaveStatus] = useState<SaveSyncStatus>('local-only');
  const [lastSaveError, setLastSaveError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [pendingQueue, setPendingQueue] = useState<PendingMutationAction[]>(
    []
  );
  const [multiplayerOpen, setMultiplayerOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);

  // Refs for async flushing & Realtime sync without stale closures
  const activeCityRef = useRef<PersistentCitySession | null>(null);
  const accessTokenRef = useRef<string | null>(null);
  const pendingQueueRef = useRef<PendingMutationAction[]>([]);
  const flushingRef = useRef(false);
  const flushPromiseRef = useRef<Promise<void> | null>(null);
  const worldStateRef = useRef<CityWorldState>(worldState);
  const screenRef = useRef<AppScreen>(screen);
  const selectedStructureIdRef = useRef<string | null>(selectedStructureId);
  const realtimeChannelRef = useRef<ReturnType<
    NonNullable<typeof supabase>['channel']
  > | null>(null);

  accessTokenRef.current = accessToken;
  screenRef.current = screen;
  selectedStructureIdRef.current = selectedStructureId;

  // Apply Dark/Light theme and Audio settings globally
  useEffect(() => {
    const root = document.documentElement;
    if (userSettings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    gameAudio.muted = !userSettings.sfxEnabled;
    gameAudio.setMusicEnabled(userSettings.musicEnabled);
    saveUserSettings(userSettings);
  }, [userSettings]);

  // Unlock background music gracefully on first user interaction if enabled
  useEffect(() => {
    const unlock = () => {
      if (userSettings.musicEnabled) {
        gameAudio.startMusic();
      }
    };
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, [userSettings.musicEnabled]);

  const handleUpdateSettings = useCallback((patch: Partial<UserSettings>) => {
    setUserSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const pushToast = useCallback(
    (message: string, tone: ToastNotice['tone'] = 'info') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, tone, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const persistPendingQueueBuffer = useCallback(
    (cityId: string | null, ops: PendingMutationAction[]) => {
      if (!cityId) return;
      try {
        if (ops.length === 0) {
          localStorage.removeItem(`${PENDING_QUEUE_PREFIX}${cityId}`);
        } else {
          localStorage.setItem(
            `${PENDING_QUEUE_PREFIX}${cityId}`,
            JSON.stringify(ops)
          );
        }
      } catch {
        // Ignore storage quota errors
      }
    },
    []
  );

  const commitActiveCity = useCallback(
    (session: PersistentCitySession | null) => {
      activeCityRef.current = session;
      setActiveCity(session);
    },
    []
  );

  const commitWorldState = useCallback(
    (
      nextOrUpdater:
        | CityWorldState
        | ((prev: CityWorldState) => CityWorldState)
    ): CityWorldState => {
      const next =
        typeof nextOrUpdater === 'function'
          ? nextOrUpdater(worldStateRef.current)
          : nextOrUpdater;
      worldStateRef.current = next;
      setWorldState(next);
      return next;
    },
    []
  );

  const commitPendingQueue = useCallback(
    (cityId: string | null, next: PendingMutationAction[]) => {
      pendingQueueRef.current = next;
      setPendingQueue(next);
      persistPendingQueueBuffer(cityId, next);
    },
    [persistPendingQueueBuffer]
  );

  const applyServerSession = useCallback(
    (session: PersistentCitySession) => {
      commitActiveCity(session);
      const queued = pendingQueueRef.current;
      const nextWorld =
        queued.length > 0
          ? applyMutationQueueToWorld(session.world, queued)
          : session.world;
      commitWorldState(nextWorld);
      setLastSavedAt(session.updatedAt);
      setSaveStatus(queued.length > 0 ? 'unsaved' : 'saved');
      setLastSaveError(null);
      try {
        localStorage.setItem(LAST_CITY_KEY, session.cityId);
      } catch {
        // Ignore storage error
      }
    },
    [commitActiveCity, commitWorldState]
  );

  const refreshCitiesAndDeletions = useCallback(async (token: string) => {
    const [cities, delData] = await Promise.all([
      listMyCities(token),
      fetchPendingDeletions(token).catch(() => ({
        requests: [],
        notifications: [],
      })),
    ]);
    setMyCities(cities);
    setPendingDeletions(delData.requests);
    setDeletionNotifications(delData.notifications);
    return { cities, delData };
  }, []);

  const flushPendingMutations = useCallback(async () => {
    if (flushPromiseRef.current) {
      return flushPromiseRef.current;
    }

    const runFlush = async () => {
      if (flushingRef.current) return;
      const city = activeCityRef.current;
      const token = accessTokenRef.current;
      if (!city || !token) return;
      if (pendingQueueRef.current.length === 0) return;

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSaveStatus('offline');
        setLastSaveError(
          'No internet connection. Pending changes will retry once online.'
        );
        return;
      }

      flushingRef.current = true;
      setSaveStatus('saving');
      setLastSaveError(null);

      const conflictRetries = new Map<string, number>();

      try {
        while (pendingQueueRef.current.length > 0) {
          const currentSession = activeCityRef.current;
          const activeToken = accessTokenRef.current;
          if (!currentSession || !activeToken) break;

          const nextOp = pendingQueueRef.current[0];

          try {
            const savedSession = await mutateSharedCity(
              activeToken,
              currentSession.cityId,
              currentSession.saveVersion,
              nextOp
            );

            // Only shift the completed op, preserving any newer ops queued while saving
            const nextQueue =
              pendingQueueRef.current[0]?.opId === nextOp.opId
                ? pendingQueueRef.current.slice(1)
                : pendingQueueRef.current.filter(
                    (item) => item.opId !== nextOp.opId
                  );
            commitPendingQueue(savedSession.cityId, nextQueue);
            applyServerSession(savedSession);
            if (nextQueue.length > 0) {
              setSaveStatus('saving');
            }

            realtimeChannelRef.current?.send({
              type: 'broadcast',
              event: 'city-mutated',
              payload: {
                cityId: savedSession.cityId,
                saveVersion: savedSession.saveVersion,
              },
            });
          } catch (err) {
            if (err instanceof CityApiError) {
              if (err.isConflict && err.latestSession) {
                const latest = err.latestSession;
                const replayCheck = applyMutationActionToWorld(
                  latest.world,
                  nextOp
                );
                const retryCount = (conflictRetries.get(nextOp.opId) ?? 0) + 1;
                conflictRetries.set(nextOp.opId, retryCount);

                const canReplaySafely =
                  replayCheck.applied &&
                  retryCount <= 3 &&
                  nextOp.type !== 'manual_save';

                if (!canReplaySafely) {
                  const nextQueue =
                    pendingQueueRef.current[0]?.opId === nextOp.opId
                      ? pendingQueueRef.current.slice(1)
                      : pendingQueueRef.current.filter(
                          (item) => item.opId !== nextOp.opId
                        );
                  commitPendingQueue(latest.cityId, nextQueue);
                  pushToast(
                    replayCheck.reason
                      ? `Conflict prevented: ${replayCheck.reason}`
                      : 'Conflict prevented: loaded newer city update from another player.',
                    'warning'
                  );
                }

                applyServerSession(latest);
                if (pendingQueueRef.current.length > 0) {
                  setSaveStatus('saving');
                }
                continue;
              }

              if (err.isNetworkError || !navigator.onLine) {
                setSaveStatus('offline');
                setLastSaveError(err.message);
                pushToast(
                  'Connection lost — unsaved changes queued for retry.',
                  'error'
                );
                break;
              }

              // Transient server/auth error (5xx / 401): keep pending op for retry instead of deleting it
              if (err.status >= 500 || err.status === 401 || err.status === 0) {
                setSaveStatus('error');
                setLastSaveError(err.message);
                pushToast(
                  'Could not save to server yet. Pending changes preserved for retry.',
                  'error'
                );
                break;
              }

              // Permanent 4xx rejection (e.g. tile occupied or structure already removed): drop only this invalid op
              const nextQueue =
                pendingQueueRef.current[0]?.opId === nextOp.opId
                  ? pendingQueueRef.current.slice(1)
                  : pendingQueueRef.current.filter(
                      (item) => item.opId !== nextOp.opId
                    );
              commitPendingQueue(currentSession.cityId, nextQueue);
              setLastSaveError(err.message);
              pushToast(err.message, 'error');
              if (err.latestSession) {
                applyServerSession(err.latestSession);
              } else {
                const refreshed = await loadSharedCity(
                  activeToken,
                  currentSession.cityId
                ).catch(() => null);
                if (refreshed) applyServerSession(refreshed);
              }
              if (pendingQueueRef.current.length > 0) {
                setSaveStatus('saving');
                continue;
              }
              setSaveStatus('error');
              break;
            }

            setSaveStatus('error');
            setLastSaveError(
              err instanceof Error ? err.message : 'Save failed.'
            );
            pushToast('Failed to save changes. Use Retry Save.', 'error');
            break;
          }
        }
      } finally {
        flushingRef.current = false;
        flushPromiseRef.current = null;
      }
    };

    const p = runFlush();
    flushPromiseRef.current = p;
    return p;
  }, [applyServerSession, commitPendingQueue, pushToast]);

  const enqueueMutation = useCallback(
    (action: PendingMutationAction) => {
      const city = activeCityRef.current;
      if (!city) return;
      const next = [...pendingQueueRef.current, action];
      commitPendingQueue(city.cityId, next);
      setSaveStatus(
        typeof navigator !== 'undefined' && !navigator.onLine
          ? 'offline'
          : 'unsaved'
      );
      void flushPendingMutations();
    },
    [commitPendingQueue, flushPendingMutations]
  );

  // 1. Check backend health on mount
  useEffect(() => {
    fetchServerHealth()
      .then((h) => setServerHealth(h))
      .catch(() => setServerHealth(null));
  }, []);

  // 2. Listen for browser online / offline events
  useEffect(() => {
    const onOffline = () => {
      if (activeCityRef.current) {
        setSaveStatus('offline');
        setLastSaveError(
          'Internet disconnected. Unsaved actions are held safely until reconnected.'
        );
        pushToast('You are offline — saves paused until reconnected.', 'error');
      }
    };
    const onOnline = () => {
      if (activeCityRef.current) {
        pushToast('Connection restored — syncing city saves...', 'info');
        void flushPendingMutations();
      }
      if (accessTokenRef.current) {
        void refreshCitiesAndDeletions(accessTokenRef.current).catch(() => {});
      }
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [flushPendingMutations, pushToast, refreshCitiesAndDeletions]);

  // 3. Supabase Auth Session Lifecycle -> Automatic Session Restore & Home Page Landing
  useEffect(() => {
    const sbClient = supabase;
    if (!sbClient) {
      setScreen('auth');
      return;
    }

    const bootstrapSession = async (token: string | null) => {
      setAccessToken(token);
      if (!token) {
        setProfile(null);
        setMyCities([]);
        commitActiveCity(null);
        commitPendingQueue(null, []);
        commitWorldState(createInitialCityState());
        setPendingDeletions([]);
        setDeletionNotifications([]);
        setSaveStatus('local-only');
        setScreen('auth');
        return;
      }

      try {
        const syncedProfile = await syncPlayerProfile(token, {
          isOnline: true,
        });
        setProfile(syncedProfile);
        await refreshCitiesAndDeletions(token);
        setScreen((prev) =>
          prev === 'boot' || prev === 'auth' ? 'home' : prev
        );
      } catch (err) {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Could not connect to Dream City server.'
        );
        setScreen((prev) => (prev === 'boot' ? 'auth' : prev));
      }
    };

    sbClient.auth.getSession().then(({ data }) => {
      void bootstrapSession(data.session?.access_token ?? null);
    });

    const { data: sub } = sbClient.auth.onAuthStateChange((_event, session) => {
      void bootstrapSession(session?.access_token ?? null);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [refreshCitiesAndDeletions]);

  // 4. Mark player offline cleanly on tab close if signed in
  useEffect(() => {
    const handleBeforeUnload = () => {
      const token = accessTokenRef.current;
      if (!token) return;
      fetch('/api/profile/sync', {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isOnline: false }),
      }).catch(() => {});
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // 5. Supabase Realtime Channel for Active Shared City (Stage 2)
  useEffect(() => {
    const sbClient = supabase;
    if (!sbClient || !activeCity?.cityId || !profile) {
      realtimeChannelRef.current = null;
      setOnlineMemberIds(new Set());
      return;
    }

    const cityId = activeCity.cityId;
    const channel = sbClient.channel(`dream-city:${cityId}`, {
      config: { presence: { key: profile.id } },
    });

    const syncFromRemote = async (incomingVersion?: number) => {
      const token = accessTokenRef.current;
      const current = activeCityRef.current;
      if (!token || !current) return;
      if (
        typeof incomingVersion === 'number' &&
        incomingVersion <= current.saveVersion
      ) {
        return;
      }
      if (pendingQueueRef.current.length > 0 || flushingRef.current) return;
      try {
        const latest = await loadSharedCity(token, cityId);
        // Re-check after async load so local builds queued mid-fetch are never overwritten
        if (pendingQueueRef.current.length > 0 || flushingRef.current) {
          if (latest.saveVersion > (activeCityRef.current?.saveVersion ?? 0)) {
            applyServerSession(latest);
          }
          return;
        }
        if (latest.saveVersion > (activeCityRef.current?.saveVersion ?? 0)) {
          applyServerSession(latest);
          pushToast(
            `City updated to v${latest.saveVersion} by a teammate.`,
            'info'
          );
        }
      } catch {
        // Ignore transient background fetch error
      }
    };

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const ids = new Set<string>(Object.keys(state));
        setOnlineMemberIds(ids);
      })
      .on('broadcast', { event: 'city-mutated' }, (msg) => {
        const ver = msg.payload?.saveVersion as number | undefined;
        void syncFromRemote(ver);
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'cities',
          filter: `id=eq.${cityId}`,
        },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            commitActiveCity(null);
            commitPendingQueue(cityId, []);
            commitWorldState(createInitialCityState());
            setScreen('worlds');
            pushToast('This multiplayer world was deleted by consensus.', 'warning');
            if (accessTokenRef.current) {
              void refreshCitiesAndDeletions(accessTokenRef.current);
            }
            return;
          }
          const newRow = payload.new as { save_version?: number } | undefined;
          void syncFromRemote(newRow?.save_version);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'city_members',
          filter: `city_id=eq.${cityId}`,
        },
        () => {
          const token = accessTokenRef.current;
          if (!token) return;
          loadSharedCity(token, cityId)
            .then((latest) => {
              setActiveCity((prev) =>
                prev
                  ? {
                      ...prev,
                      members: latest.members,
                    }
                  : latest
              );
            })
            .catch(() => {});
        }
      )
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            playerId: profile.id,
            displayName: profile.displayName,
            avatarColor: profile.avatarColor,
          });
        }
      });

    realtimeChannelRef.current = channel;

    return () => {
      sbClient.removeChannel(channel);
      realtimeChannelRef.current = null;
    };
  }, [
    activeCity?.cityId,
    applyServerSession,
    profile,
    pushToast,
    refreshCitiesAndDeletions,
  ]);

  // 5b. Realtime Deletion Request & Notice Subscription for Signed-In Player
  useEffect(() => {
    const sbClient = supabase;
    if (!sbClient || !profile || !accessToken) return;

    const delChannel = sbClient
      .channel(`dream-city-deletions:${profile.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'city_deletion_requests' },
        () => {
          if (accessTokenRef.current) {
            void refreshCitiesAndDeletions(accessTokenRef.current);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'city_deletion_votes' },
        () => {
          if (accessTokenRef.current) {
            void refreshCitiesAndDeletions(accessTokenRef.current);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'city_deletion_notices',
          filter: `recipient_id=eq.${profile.id}`,
        },
        () => {
          if (accessTokenRef.current) {
            void refreshCitiesAndDeletions(accessTokenRef.current);
          }
        }
      )
      .subscribe();

    return () => {
      sbClient.removeChannel(delChannel);
    };
  }, [accessToken, profile, refreshCitiesAndDeletions]);

  // 6. Active Play Time Tracking Heartbeat (when actively playing a saved world)
  useEffect(() => {
    if (screen !== 'playing' || !activeCity?.cityId || !accessToken) return;
    const cityId = activeCity.cityId;
    const timer = window.setInterval(() => {
      const token = accessTokenRef.current;
      if (!token || (typeof navigator !== 'undefined' && !navigator.onLine)) {
        return;
      }
      trackCityPlayTime(token, cityId, 15)
        .then((res) => {
          setProfile((prev) =>
            prev
              ? { ...prev, totalPlayTimeSeconds: res.totalPlayTimeSeconds }
              : prev
          );
        })
        .catch(() => {});
    }, 15000);
    return () => window.clearInterval(timer);
  }, [accessToken, activeCity?.cityId, screen]);

  // 7. Periodic Economy Cycle + Autosave Retry Timer
  useEffect(() => {
    if (!economyRunning || screen !== 'playing') return;
    const timer = window.setInterval(() => {
      if (activeCityRef.current) {
        if (pendingQueueRef.current.length === 0 && !flushingRef.current) {
          enqueueMutation({
            opId: makeOpId(),
            type: 'cycle_income',
            cycles: 1,
          });
        }
      } else {
        commitWorldState((prev) => {
          const delta = prev.metrics.netIncomePerCycle;
          if (delta === 0) return prev;
          return {
            ...prev,
            metrics: {
              ...prev.metrics,
              treasury: Math.max(0, prev.metrics.treasury + delta),
            },
          };
        });
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, [commitWorldState, economyRunning, enqueueMutation, screen]);

  // Periodic autosave checkpoint every 20 seconds when playing a saved city
  useEffect(() => {
    if (screen !== 'playing' || !activeCity?.cityId) return;
    const timer = window.setInterval(() => {
      if (pendingQueueRef.current.length > 0) {
        void flushPendingMutations();
      } else if (worldStateRef.current.autoCycleTime && !flushingRef.current) {
        enqueueMutation({
          opId: makeOpId(),
          type: 'sync_settings',
          timeOfDay: worldStateRef.current.timeOfDay,
          autoCycleTime: worldStateRef.current.autoCycleTime,
          weather: worldStateRef.current.weather,
        });
      }
    }, 20000);
    return () => window.clearInterval(timer);
  }, [activeCity?.cityId, enqueueMutation, flushPendingMutations, screen]);

  // Auto day/night visual progression when in playing mode
  useEffect(() => {
    if (screen !== 'playing' || !worldState.autoCycleTime) return;
    const timer = window.setInterval(() => {
      commitWorldState((prev) => ({
        ...prev,
        timeOfDay: (prev.timeOfDay + 0.08) % 24,
      }));
    }, 250);
    return () => window.clearInterval(timer);
  }, [commitWorldState, screen, worldState.autoCycleTime]);

  // Keyboard shortcuts: R to rotate build, Esc to inspect (only while playing)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (screenRef.current !== 'playing') return;
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      if (e.code === 'KeyR') {
        setBuildRotation((r) => ((r + 1) % 4) as 0 | 1 | 2 | 3);
      } else if (e.code === 'Escape') {
        setActiveTool({ mode: 'inspect' });
        setSelectedStructureId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Stage 1 Gameplay Handlers (enhanced with Stage 2 server persistence when in a city)
  const handleSelectCategory = useCallback((cat: BuildCategory) => {
    setActiveCategory(cat);
    if (cat === 'roads') {
      setActiveTool({ mode: 'build', kind: 'road_street' });
    } else if (cat === 'farming') {
      setActiveTool({ mode: 'build', kind: 'farm_wheat' });
    } else if (cat === 'buildings') {
      setActiveTool({ mode: 'build', kind: 'res_cottage' });
    } else if (cat === 'services') {
      setActiveTool({ mode: 'build', kind: 'svc_park' });
    } else {
      setActiveTool({ mode: 'inspect' });
    }
  }, []);

  const handlePlaceAt = useCallback(
    (gx: number, gz: number) => {
      if (activeTool.mode !== 'build') return;
      const currentWorld = worldStateRef.current;
      const check = canPlaceStructure(
        currentWorld,
        activeTool.kind,
        gx,
        gz,
        buildRotation
      );
      if (!check.ok) {
        gameAudio.playError();
        pushToast(check.reason || 'Cannot build here.', 'error');
        return;
      }

      const structureId = makeStructureId(activeTool.kind, gx, gz);
      const result = placeStructureInState(
        currentWorld,
        activeTool.kind,
        gx,
        gz,
        buildRotation,
        structureId
      );
      if (!result) return;

      const item = STRUCTURE_CATALOG[activeTool.kind];
      gameAudio.playBuild(Boolean(item.isRoad));
      commitWorldState(result.nextState);
      setSelectedStructureId(null);
      pushToast(
        `Built ${item.name} (-${formatRupees(item.cost)})`,
        'success'
      );

      if (activeCityRef.current) {
        enqueueMutation({
          opId: makeOpId(),
          type: 'build',
          kind: activeTool.kind,
          gx,
          gz,
          rotation: buildRotation,
          structureId: result.placed.id,
        });
      }
    },
    [activeTool, buildRotation, commitWorldState, enqueueMutation, pushToast]
  );

  const handleRemoveStructure = useCallback(
    (id: string) => {
      const result = removeStructureInState(worldStateRef.current, id);
      if (!result) return;
      gameAudio.playBulldoze();
      commitWorldState(result.nextState);
      if (selectedStructureIdRef.current === id) {
        setSelectedStructureId(null);
      }
      const item = STRUCTURE_CATALOG[result.removed.kind];
      pushToast(
        `Removed ${item.name} (+${formatRupees(result.refund)} refund)`,
        'warning'
      );

      if (activeCityRef.current) {
        enqueueMutation({
          opId: makeOpId(),
          type: 'remove',
          structureId: id,
        });
      }
    },
    [commitWorldState, enqueueMutation, pushToast]
  );

  const handleExpandLand = useCallback(() => {
    const currentWorld = worldStateRef.current;
    const idx = LAND_EXPANSION_TIERS.findIndex(
      (t) => t.radius === currentWorld.unlockedRadius
    );
    if (idx < 0 || idx >= LAND_EXPANSION_TIERS.length - 1) return;
    const nextTier = LAND_EXPANSION_TIERS[idx + 1];
    if (currentWorld.metrics.treasury < nextTier.cost) {
      gameAudio.playError();
      pushToast(
        `Need ${formatRupees(nextTier.cost)} to expand city land.`,
        'error'
      );
      return;
    }
    gameAudio.playExpand();
    commitWorldState((prev) => ({
      ...prev,
      unlockedRadius: nextTier.radius,
      metrics: {
        ...prev.metrics,
        treasury: prev.metrics.treasury - nextTier.cost,
      },
    }));
    pushToast(`City expanded to ${nextTier.label}!`, 'success');

    if (activeCityRef.current) {
      enqueueMutation({
        opId: makeOpId(),
        type: 'expand_land',
        targetRadius: nextTier.radius,
      });
    }
  }, [commitWorldState, enqueueMutation, pushToast]);

  const handleToggleMute = useCallback(() => {
    handleUpdateSettings({ sfxEnabled: !userSettings.sfxEnabled });
  }, [handleUpdateSettings, userSettings.sfxEnabled]);

  // Stage 2 & 2.5 Auth Handlers
  const handleLogin = async (email: string, password: string) => {
    if (!supabase) return;
    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
      setAuthInfo('Signed in successfully.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegister = async (
    email: string,
    password: string,
    displayName: string
  ) => {
    if (!supabase) return;
    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: displayName },
        },
      });
      if (error) throw error;
      if (data.session) {
        setAuthInfo('Player account created and signed in!');
      } else {
        setAuthInfo(
          'Account registered! Check your email inbox to confirm your address, then login.'
        );
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Registration failed.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetPassword = async (email: string) => {
    if (!supabase) return;
    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin,
      });
      if (error) throw error;
      setAuthInfo('Password reset link sent to your email.');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not send reset email.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    if (!supabase) return;
    setAuthBusy(true);
    try {
      await flushPendingMutations();
      if (accessToken) {
        await syncPlayerProfile(accessToken, { isOnline: false }).catch(
          () => {}
        );
      }
      await supabase.auth.signOut();
      localStorage.removeItem(LAST_CITY_KEY);
      commitActiveCity(null);
      setProfile(null);
      setMyCities([]);
      setPendingDeletions([]);
      setDeletionNotifications([]);
      commitPendingQueue(null, []);
      commitWorldState(createInitialCityState());
      setSaveStatus('local-only');
      setMultiplayerOpen(false);
      setScreen('auth');
      setAuthInfo('Logged out safely. Your worlds remain preserved.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUpdateProfile = async (opts: {
    displayName?: string;
    avatarColor?: string;
    avatarIcon?: AvatarIconId;
  }) => {
    if (!accessToken) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const updated = await syncPlayerProfile(accessToken, {
        ...opts,
        isOnline: true,
      });
      setProfile(updated);
      setAuthInfo('Profile updated.');
      if (activeCity) {
        const refreshed = await loadSharedCity(accessToken, activeCity.cityId);
        applyServerSession(refreshed);
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Failed to update profile.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRefreshCities = async () => {
    if (!accessToken) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await refreshCitiesAndDeletions(accessToken);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not load saved worlds.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCreateCity = async (
    name: string,
    gameMode: GameMode = 'multiplayer'
  ) => {
    if (!accessToken) return;
    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    try {
      const session = await createSharedCity(accessToken, name, gameMode);
      commitPendingQueue(session.cityId, []);
      applyServerSession(session);
      await refreshCitiesAndDeletions(accessToken);
      pushToast(
        gameMode === 'solo'
          ? `Created Solo World: ${name}`
          : `Created ${name} (${session.inviteCode})`,
        'success'
      );
      setMultiplayerOpen(false);
      setScreen('playing');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Failed to create world.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleJoinCity = async (inviteCode: string) => {
    if (!accessToken) return;
    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    try {
      const session = await joinSharedCity(accessToken, inviteCode);
      commitPendingQueue(session.cityId, []);
      applyServerSession(session);
      await refreshCitiesAndDeletions(accessToken);
      pushToast(`Joined ${session.world.cityName}!`, 'success');
      setMultiplayerOpen(false);
      setScreen('playing');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not join shared world.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleOpenCity = async (cityId: string) => {
    if (!accessToken) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const session = await loadSharedCity(accessToken, cityId);

      // Restore any offline queued mutations cleanly before projecting onto loaded session
      let bufferedOps: PendingMutationAction[] = [];
      const bufferedRaw = localStorage.getItem(
        `${PENDING_QUEUE_PREFIX}${cityId}`
      );
      if (bufferedRaw) {
        try {
          const parsed = JSON.parse(bufferedRaw) as PendingMutationAction[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            bufferedOps = parsed;
          }
        } catch {
          localStorage.removeItem(`${PENDING_QUEUE_PREFIX}${cityId}`);
        }
      }

      commitPendingQueue(cityId, bufferedOps);
      applyServerSession(session);

      if (bufferedOps.length > 0) {
        setSaveStatus('unsaved');
        window.setTimeout(() => void flushPendingMutations(), 300);
      }

      await refreshCitiesAndDeletions(accessToken);
      pushToast(
        `Loaded ${session.world.cityName} (Save v${session.saveVersion})`,
        'success'
      );
      setMultiplayerOpen(false);
      setScreen('playing');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to load world.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleManualSave = useCallback(async () => {
    if (!activeCityRef.current) return;
    if (pendingQueueRef.current.length > 0 || flushingRef.current) {
      await flushPendingMutations();
      return;
    }
    enqueueMutation({
      opId: makeOpId(),
      type: 'manual_save',
      timeOfDay: worldStateRef.current.timeOfDay,
      autoCycleTime: worldStateRef.current.autoCycleTime,
      weather: worldStateRef.current.weather,
    });
  }, [enqueueMutation, flushPendingMutations]);

  const handleReturnHomeFromGame = useCallback(async () => {
    await flushPendingMutations();
    if (accessTokenRef.current && activeCityRef.current) {
      await leaveSharedCity(
        accessTokenRef.current,
        activeCityRef.current.cityId,
        false
      ).catch(() => {});
      await refreshCitiesAndDeletions(accessTokenRef.current).catch(() => {});
    }
    setScreen('home');
  }, [flushPendingMutations, refreshCitiesAndDeletions]);

  const handleExitToLobby = async () => {
    await flushPendingMutations();
    if (accessToken && activeCity) {
      await leaveSharedCity(accessToken, activeCity.cityId, false).catch(
        () => {}
      );
    }
    localStorage.removeItem(LAST_CITY_KEY);
    commitActiveCity(null);
    commitPendingQueue(null, []);
    setSaveStatus('local-only');
    commitWorldState(createInitialCityState());
    if (accessToken) {
      await refreshCitiesAndDeletions(accessToken).catch(() => {});
    }
    setMultiplayerOpen(false);
    setScreen('worlds');
  };

  const handleLeaveCityPermanently = async () => {
    if (!accessToken || !activeCity) return;
    setAuthBusy(true);
    try {
      await leaveSharedCity(accessToken, activeCity.cityId, true);
      localStorage.removeItem(LAST_CITY_KEY);
      localStorage.removeItem(`${PENDING_QUEUE_PREFIX}${activeCity.cityId}`);
      commitActiveCity(null);
      commitPendingQueue(null, []);
      setSaveStatus('local-only');
      commitWorldState(createInitialCityState());
      await refreshCitiesAndDeletions(accessToken);
      setMultiplayerOpen(false);
      setScreen('worlds');
      setAuthInfo('Left the shared city group.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to leave city.');
    } finally {
      setAuthBusy(false);
    }
  };

  // Stage 2.5 Deletion Handlers
  const handleRequestSoloDeleteCode = async (cityId: string) => {
    if (!accessToken) throw new Error('Not signed in.');
    return requestSoloWorldDeletion(accessToken, cityId);
  };

  const handleVerifySoloDeleteCode = async (
    cityId: string,
    challengeId: string,
    code: string
  ) => {
    if (!accessToken) throw new Error('Not signed in.');
    return verifySoloWorldDeletionCode(accessToken, cityId, challengeId, code);
  };

  const handleConfirmSoloDelete = async (
    cityId: string,
    challengeId: string,
    code: string
  ) => {
    if (!accessToken) throw new Error('Not signed in.');
    await confirmSoloWorldDeletion(accessToken, cityId, challengeId, code);
    if (activeCity?.cityId === cityId) {
      commitActiveCity(null);
      commitPendingQueue(cityId, []);
      commitWorldState(createInitialCityState());
    }
    localStorage.removeItem(`${PENDING_QUEUE_PREFIX}${cityId}`);
    if (localStorage.getItem(LAST_CITY_KEY) === cityId) {
      localStorage.removeItem(LAST_CITY_KEY);
    }
    await refreshCitiesAndDeletions(accessToken);
    pushToast('World deleted permanently.', 'warning');
  };

  const handleRequestMultiplayerDelete = async (cityId: string) => {
    if (!accessToken) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await requestMultiplayerWorldDeletion(accessToken, cityId);
      await refreshCitiesAndDeletions(accessToken);
      pushToast(
        'Deletion request sent to all other members for approval.',
        'info'
      );
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not send deletion request.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRespondMultiplayerDelete = async (
    cityId: string,
    requestId: string,
    decision: 'approved' | 'rejected'
  ) => {
    if (!accessToken) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await respondMultiplayerWorldDeletion(
        accessToken,
        cityId,
        requestId,
        decision
      );
      await refreshCitiesAndDeletions(accessToken);
      if (res.status === 'completed') {
        if (activeCity?.cityId === cityId) {
          commitActiveCity(null);
          commitPendingQueue(cityId, []);
          commitWorldState(createInitialCityState());
        }
        pushToast('All members approved. World deleted permanently.', 'warning');
      } else if (res.status === 'rejected') {
        pushToast('Deletion request rejected. World remains safe.', 'success');
      } else {
        pushToast('Approval recorded. Waiting for remaining members.', 'info');
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Failed to submit response.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCancelMultiplayerDelete = async (
    cityId: string,
    requestId: string
  ) => {
    if (!accessToken) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      await cancelMultiplayerWorldDeletion(accessToken, cityId, requestId);
      await refreshCitiesAndDeletions(accessToken);
      pushToast('Deletion request cancelled.', 'info');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not cancel request.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDismissDeletionNotice = async (noticeId: string) => {
    if (!accessToken) return;
    await markDeletionNoticeRead(accessToken, noticeId).catch(() => {});
    setDeletionNotifications((prev) => prev.filter((n) => n.id !== noticeId));
  };

  const handleConfirmExit = async () => {
    setSavingBeforeExit(true);
    try {
      await flushPendingMutations();
      if (accessTokenRef.current) {
        await syncPlayerProfile(accessTokenRef.current, {
          isOnline: false,
        }).catch(() => {});
      }
      setExitModalOpen(false);
      setExitedScreen(true);
      try {
        window.close();
      } catch {
        // Browsers ignore window.close() for user-opened tabs; safe exit screen handles it
      }
    } finally {
      setSavingBeforeExit(false);
    }
  };

  const liveMembers: CityMemberInfo[] = useMemo(() => {
    if (!activeCity) return [];
    return activeCity.members.map((m) => ({
      ...m,
      isOnline:
        onlineMemberIds.has(m.playerId) ||
        m.playerId === profile?.id ||
        m.isOnline,
    }));
  }, [activeCity, onlineMemberIds, profile?.id]);

  const selectedStructure = useMemo(
    () =>
      worldState.structures.find((s) => s.id === selectedStructureId) ?? null,
    [selectedStructureId, worldState.structures]
  );

  const pendingApprovalCount = useMemo(
    () =>
      pendingDeletions.filter(
        (req) =>
          req.status === 'pending' &&
          req.requestedBy !== profile?.id &&
          req.votes.some(
            (v) => v.playerId === profile?.id && v.decision === 'pending'
          )
      ).length,
    [pendingDeletions, profile?.id]
  );

  const isPlaying = screen === 'playing';

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* Persistent 3D World Viewport: Interactive when playing, Scenic Auto-Orbit Backdrop on Home/Menu screens */}
      <CityViewport
        worldState={worldState}
        activeTool={activeTool}
        buildRotation={buildRotation}
        selectedStructureId={selectedStructureId}
        cameraRequest={cameraRequest}
        scenicOrbitMode={!isPlaying}
        graphicsQuality={userSettings.graphicsQuality}
        cameraSpeed={userSettings.cameraSpeed}
        invertZoom={userSettings.invertZoom}
        onPlaceAt={handlePlaceAt}
        onRemoveStructure={handleRemoveStructure}
        onSelectStructure={setSelectedStructureId}
        onHoverTileChange={setHoverInfo}
      />

      {screen === 'boot' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/90 text-white">
          <div className="text-center space-y-2">
            <div className="font-display text-2xl font-extrabold tracking-tight">
              DREAM <span className="text-sky-400">CITY</span>
            </div>
            <p className="text-xs text-slate-400">Restoring your session...</p>
          </div>
        </div>
      )}

      {screen === 'auth' && (
        <AuthScreen
          supabaseConfigured={isSupabaseBrowserConfigured}
          serverHealth={serverHealth}
          busy={authBusy}
          authError={authError}
          authInfo={authInfo}
          onLogin={handleLogin}
          onRegister={handleRegister}
          onResetPassword={handleResetPassword}
          onEnterLocalPreview={
            !isSupabaseBrowserConfigured || !serverHealth?.supabaseAdminConfigured
              ? () => setScreen('home')
              : undefined
          }
        />
      )}

      {screen === 'home' && (
        <HomePage
          profile={profile}
          language={userSettings.language}
          pendingApprovalCount={pendingApprovalCount}
          notifications={deletionNotifications}
          onStartGame={() => {
            setAuthError(null);
            if (accessToken) void handleRefreshCities();
            setScreen('worlds');
          }}
          onOpenSettings={() => setScreen('settings')}
          onOpenProfile={() => {
            setAuthError(null);
            setAuthInfo(null);
            setScreen('profile');
          }}
          onOpenExit={() => setExitModalOpen(true)}
        />
      )}

      {screen === 'worlds' && (
        <MyWorldsScreen
          profile={profile}
          language={userSettings.language}
          cities={myCities}
          pendingRequests={pendingDeletions}
          notifications={deletionNotifications}
          busy={authBusy}
          error={authError}
          onBack={() => setScreen('home')}
          onRefresh={handleRefreshCities}
          onCreateWorld={handleCreateCity}
          onJoinWorld={handleJoinCity}
          onOpenWorld={handleOpenCity}
          onEnterLocalStage1={() => {
            commitActiveCity(null);
            commitPendingQueue(null, []);
            commitWorldState(createInitialCityState());
            setScreen('playing');
          }}
          onRequestSoloDeleteCode={handleRequestSoloDeleteCode}
          onVerifySoloDeleteCode={handleVerifySoloDeleteCode}
          onConfirmSoloDelete={handleConfirmSoloDelete}
          onRequestMultiplayerDelete={handleRequestMultiplayerDelete}
          onRespondMultiplayerDelete={handleRespondMultiplayerDelete}
          onCancelMultiplayerDelete={handleCancelMultiplayerDelete}
          onDismissNotice={handleDismissDeletionNotice}
        />
      )}

      {screen === 'settings' && (
        <SettingsScreen
          settings={userSettings}
          onUpdateSettings={handleUpdateSettings}
          onBack={() => setScreen('home')}
        />
      )}

      {screen === 'profile' && (
        <ProfileScreen
          profile={profile}
          myCities={myCities}
          busy={authBusy}
          authError={authError}
          authInfo={authInfo}
          onUpdateProfile={handleUpdateProfile}
          onResetPassword={handleResetPassword}
          onOpenSettings={() => setScreen('settings')}
          onLogout={handleLogout}
          onBack={() => setScreen('home')}
        />
      )}

      {isPlaying && (
        <GameHUD
          worldState={worldState}
          activeTool={activeTool}
          activeCategory={activeCategory}
          buildRotation={buildRotation}
          selectedStructure={selectedStructure}
          hoverInfo={hoverInfo}
          economyRunning={economyRunning}
          muted={!userSettings.sfxEnabled}
          toasts={toasts}
          profile={profile}
          activeCityId={activeCity?.cityId ?? null}
          saveVersion={activeCity?.saveVersion ?? 1}
          saveStatus={saveStatus}
          lastSaveError={lastSaveError}
          pendingCount={pendingQueue.length}
          liveMembers={liveMembers}
          onOpenMultiplayer={() => {
            setAuthError(null);
            setAuthInfo(null);
            setMultiplayerOpen(true);
          }}
          onManualSave={() => void handleManualSave()}
          onSelectCategory={handleSelectCategory}
          onSelectTool={(tool) => {
            setActiveTool(tool);
            if (tool.mode !== 'inspect') setSelectedStructureId(null);
          }}
          onRotateBuild={() =>
            setBuildRotation((r) => ((r + 1) % 4) as 0 | 1 | 2 | 3)
          }
          onCameraPreset={(preset) =>
            setCameraRequest((prev) => ({ preset, seq: (prev?.seq ?? 0) + 1 }))
          }
          onTimeChange={(hour) => {
            const updated = commitWorldState((prev) => ({
              ...prev,
              timeOfDay: hour,
            }));
            if (activeCityRef.current) {
              enqueueMutation({
                opId: makeOpId(),
                type: 'sync_settings',
                timeOfDay: hour,
                autoCycleTime: updated.autoCycleTime,
                weather: updated.weather,
              });
            }
          }}
          onToggleAutoTime={() => {
            const updated = commitWorldState((prev) => ({
              ...prev,
              autoCycleTime: !prev.autoCycleTime,
            }));
            if (activeCityRef.current) {
              enqueueMutation({
                opId: makeOpId(),
                type: 'sync_settings',
                timeOfDay: updated.timeOfDay,
                autoCycleTime: updated.autoCycleTime,
                weather: updated.weather,
              });
            }
          }}
          onWeatherChange={(weather: WeatherType) => {
            const updated = commitWorldState((prev) => ({ ...prev, weather }));
            if (activeCityRef.current) {
              enqueueMutation({
                opId: makeOpId(),
                type: 'sync_settings',
                timeOfDay: updated.timeOfDay,
                autoCycleTime: updated.autoCycleTime,
                weather,
              });
            }
          }}
          onExpandLand={handleExpandLand}
          onRemoveStructure={handleRemoveStructure}
          onDeselectStructure={() => setSelectedStructureId(null)}
          onToggleEconomy={() => setEconomyRunning((v) => !v)}
          onToggleMute={handleToggleMute}
          onReturnHome={() => void handleReturnHomeFromGame()}
        />
      )}

      <MultiplayerModal
        open={multiplayerOpen}
        onClose={() => setMultiplayerOpen(false)}
        supabaseConfigured={isSupabaseBrowserConfigured}
        serverHealth={serverHealth}
        profile={profile}
        myCities={myCities}
        activeCity={activeCity}
        liveMembers={liveMembers}
        saveStatus={saveStatus}
        lastSaveError={lastSaveError}
        lastSavedAt={lastSavedAt}
        pendingCount={pendingQueue.length}
        busy={authBusy}
        authError={authError}
        authInfo={authInfo}
        onLogin={handleLogin}
        onRegister={handleRegister}
        onResetPassword={handleResetPassword}
        onLogout={handleLogout}
        onUpdateDisplayName={(displayName) =>
          handleUpdateProfile({ displayName })
        }
        onRefreshCities={handleRefreshCities}
        onCreateCity={(name) => handleCreateCity(name, 'multiplayer')}
        onJoinCity={handleJoinCity}
        onOpenCity={handleOpenCity}
        onManualSave={handleManualSave}
        onExitToLobby={handleExitToLobby}
        onLeaveCityPermanently={handleLeaveCityPermanently}
      />

      <ExitConfirmModal
        open={exitModalOpen}
        exited={exitedScreen}
        savingBeforeExit={savingBeforeExit}
        hasActiveSession={Boolean(profile)}
        onConfirmExit={handleConfirmExit}
        onCancel={() => setExitModalOpen(false)}
        onReturnToHome={() => {
          setExitedScreen(false);
          setScreen('home');
        }}
      />
    </main>
  );
}
