import type { CityDeletionVote, GameMode } from './types.ts';

export const ALLOWED_AVATAR_PALETTE = [
  '#38bdf8',
  '#34d399',
  '#fbbf24',
  '#f472b6',
  '#a78bfa',
  '#fb7185',
  '#fb923c',
  '#2dd4bf',
] as const;

export const ALLOWED_AVATAR_ICONS = [
  'city',
  'crown',
  'trees',
  'tractor',
  'building',
  'compass',
] as const;

export const SOLO_DELETE_TTL_MS = 5 * 60 * 1000;

export interface SoloChallengeRecord {
  id: string;
  cityId: string;
  ownerId: string;
  code: string;
  expiresAt: string;
  verifiedAt: string | null;
  consumedAt: string | null;
}

export function validateSoloChallengeInput(
  challenge: SoloChallengeRecord | null,
  opts: {
    userId: string;
    cityId: string;
    enteredCode: string;
    nowMs?: number;
    requireVerified?: boolean;
  }
): { ok: true } | { ok: false; status: number; error: string } {
  if (!challenge) {
    return {
      ok: false,
      status: 404,
      error: 'Verification challenge not found. Request a new code.',
    };
  }
  if (challenge.cityId !== opts.cityId || challenge.ownerId !== opts.userId) {
    return {
      ok: false,
      status: 403,
      error: 'You are not authorized to confirm this deletion challenge.',
    };
  }
  if (challenge.consumedAt) {
    return {
      ok: false,
      status: 409,
      error: 'This deletion challenge has already been used.',
    };
  }
  const nowMs = opts.nowMs ?? Date.now();
  const expiresMs = new Date(challenge.expiresAt).getTime();
  if (!Number.isFinite(expiresMs) || nowMs > expiresMs) {
    return {
      ok: false,
      status: 410,
      error: 'Verification code expired. Please request a new code.',
    };
  }
  if (opts.enteredCode.trim() !== challenge.code) {
    return {
      ok: false,
      status: 400,
      error: 'Verification code does not match. Enter the exact code.',
    };
  }
  if (opts.requireVerified && !challenge.verifiedAt) {
    return {
      ok: false,
      status: 400,
      error: 'Please verify the confirmation code before final deletion.',
    };
  }
  return { ok: true };
}

export function evaluateMultiplayerDeletionVotes(
  requestedBy: string,
  votes: Pick<CityDeletionVote, 'playerId' | 'decision'>[]
): 'pending' | 'rejected' | 'approved_all' {
  const otherVotes = votes.filter((v) => v.playerId !== requestedBy);
  if (otherVotes.length === 0) {
    return 'pending';
  }
  if (otherVotes.some((v) => v.decision === 'rejected')) {
    return 'rejected';
  }
  if (otherVotes.every((v) => v.decision === 'approved')) {
    return 'approved_all';
  }
  return 'pending';
}

export function resolveWorldStatus(
  playTimeSeconds: number,
  saveVersion: number
): 'new' | 'played' {
  return playTimeSeconds > 0 || saveVersion > 1 ? 'played' : 'new';
}

export function normalizeGameMode(
  mode: unknown,
  maxPlayers?: number | null
): GameMode {
  if (mode === 'solo' || maxPlayers === 1) return 'solo';
  return 'multiplayer';
}
