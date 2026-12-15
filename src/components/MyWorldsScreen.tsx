import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Check,
  Clock,
  Copy,
  Globe2,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { formatRupees } from '../game/catalog';
import { formatPlayTime, getUiCopy } from '../game/settings';
import type {
  AppLanguage,
  CityDeletionRequest,
  CitySummary,
  DeletionNotification,
  GameMode,
  PlayerProfile,
  SoloDeleteChallenge,
} from '../game/types';

interface MyWorldsScreenProps {
  profile: PlayerProfile | null;
  language: AppLanguage;
  cities: CitySummary[];
  pendingRequests: CityDeletionRequest[];
  notifications: DeletionNotification[];
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onCreateWorld: (name: string, gameMode: GameMode) => Promise<void>;
  onJoinWorld: (inviteCode: string) => Promise<void>;
  onOpenWorld: (cityId: string) => Promise<void>;
  onEnterLocalStage1?: () => void;
  // Solo Deletion
  onRequestSoloDeleteCode: (cityId: string) => Promise<SoloDeleteChallenge>;
  onVerifySoloDeleteCode: (
    cityId: string,
    challengeId: string,
    code: string
  ) => Promise<{ verified: boolean }>;
  onConfirmSoloDelete: (
    cityId: string,
    challengeId: string,
    code: string
  ) => Promise<void>;
  // Multiplayer Deletion
  onRequestMultiplayerDelete: (cityId: string) => Promise<void>;
  onRespondMultiplayerDelete: (
    cityId: string,
    requestId: string,
    decision: 'approved' | 'rejected'
  ) => Promise<void>;
  onCancelMultiplayerDelete: (cityId: string, requestId: string) => Promise<void>;
  onDismissNotice: (noticeId: string) => Promise<void>;
}

function formatDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const MyWorldsScreen: React.FC<MyWorldsScreenProps> = ({
  profile,
  language,
  cities,
  pendingRequests,
  notifications,
  busy,
  error,
  onBack,
  onRefresh,
  onCreateWorld,
  onJoinWorld,
  onOpenWorld,
  onEnterLocalStage1,
  onRequestSoloDeleteCode,
  onVerifySoloDeleteCode,
  onConfirmSoloDelete,
  onRequestMultiplayerDelete,
  onRespondMultiplayerDelete,
  onCancelMultiplayerDelete,
  onDismissNotice,
}) => {
  const copy = getUiCopy(language);
  const [categoryTab, setCategoryTab] = useState<'all' | 'solo' | 'multiplayer'>(
    'all'
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [newWorldName, setNewWorldName] = useState('');
  const [newWorldMode, setNewWorldMode] = useState<GameMode>('solo');
  const [inviteInput, setInviteInput] = useState('');
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);

  // Solo Deletion State
  const [soloDeleteTarget, setSoloDeleteTarget] = useState<CitySummary | null>(
    null
  );
  const [soloStep, setSoloStep] = useState<
    'warning' | 'code_entry' | 'final_confirm'
  >('warning');
  const [soloChallenge, setSoloChallenge] =
    useState<SoloDeleteChallenge | null>(null);
  const [soloCodeInput, setSoloCodeInput] = useState('');
  const [soloModalError, setSoloModalError] = useState<string | null>(null);
  const [soloBusy, setSoloBusy] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  // Multiplayer Deletion Initiation Modal State
  const [mpDeleteTarget, setMpDeleteTarget] = useState<CitySummary | null>(
    null
  );

  useEffect(() => {
    if (!soloChallenge?.expiresAt) {
      setRemainingSeconds(0);
      return;
    }
    const update = () => {
      const diff = Math.max(
        0,
        Math.floor(
          (new Date(soloChallenge.expiresAt).getTime() - Date.now()) / 1000
        )
      );
      setRemainingSeconds(diff);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [soloChallenge?.expiresAt]);

  const soloWorlds = cities.filter((c) => c.gameMode === 'solo');
  const multiplayerWorlds = cities.filter((c) => c.gameMode === 'multiplayer');
  const playedCount = cities.filter((c) => c.status === 'played').length;

  const pendingReqByCity = new Map<string, CityDeletionRequest>();
  for (const req of pendingRequests) {
    if (req.status === 'pending') pendingReqByCity.set(req.cityId, req);
  }

  const actionableApprovals = pendingRequests.filter(
    (req) =>
      req.status === 'pending' &&
      req.requestedBy !== profile?.id &&
      req.votes.some(
        (v) => v.playerId === profile?.id && v.decision === 'pending'
      )
  );

  const nonPendingNotices = notifications.filter(
    (n) => n.type !== 'pending_approval'
  );

  const resetSoloModal = () => {
    setSoloDeleteTarget(null);
    setSoloStep('warning');
    setSoloChallenge(null);
    setSoloCodeInput('');
    setSoloModalError(null);
    setSoloBusy(false);
  };

  const handleStartDeleteClick = (city: CitySummary) => {
    // Use Solo code-verification flow if Solo world OR Multiplayer world with only 1 member (owner alone)
    if (city.gameMode === 'solo' || city.memberCount <= 1) {
      setSoloDeleteTarget(city);
      setSoloStep('warning');
      setSoloChallenge(null);
      setSoloCodeInput('');
      setSoloModalError(null);
    } else {
      setMpDeleteTarget(city);
    }
  };

  const handleGenerateSoloCode = async () => {
    if (!soloDeleteTarget) return;
    setSoloBusy(true);
    setSoloModalError(null);
    try {
      const challenge = await onRequestSoloDeleteCode(soloDeleteTarget.id);
      setSoloChallenge(challenge);
      setSoloStep('code_entry');
    } catch (err) {
      setSoloModalError(
        err instanceof Error ? err.message : 'Failed to generate code.'
      );
    } finally {
      setSoloBusy(false);
    }
  };

  const handleVerifySoloCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!soloDeleteTarget || !soloChallenge) return;
    setSoloBusy(true);
    setSoloModalError(null);
    try {
      const res = await onVerifySoloDeleteCode(
        soloDeleteTarget.id,
        soloChallenge.challengeId,
        soloCodeInput.trim()
      );
      if (res.verified) {
        setSoloStep('final_confirm');
      }
    } catch (err) {
      setSoloModalError(
        err instanceof Error ? err.message : 'Code verification failed.'
      );
    } finally {
      setSoloBusy(false);
    }
  };

  const handleFinalSoloDelete = async () => {
    if (!soloDeleteTarget || !soloChallenge) return;
    setSoloBusy(true);
    setSoloModalError(null);
    try {
      await onConfirmSoloDelete(
        soloDeleteTarget.id,
        soloChallenge.challengeId,
        soloCodeInput.trim()
      );
      resetSoloModal();
    } catch (err) {
      setSoloModalError(
        err instanceof Error ? err.message : 'Failed to delete world.'
      );
    } finally {
      setSoloBusy(false);
    }
  };

  const renderWorldCard = (city: CitySummary) => {
    const pendingReq = pendingReqByCity.get(city.id);
    const isOwner = city.ownerId === profile?.id;
    const isSolo = city.gameMode === 'solo';

    return (
      <div
        key={city.id}
        className="rounded-2xl bg-slate-50 dark:bg-slate-950/85 border border-slate-200 dark:border-white/10 p-4 flex flex-col justify-between gap-4 shadow-sm"
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white truncate">
                {city.name}
              </h3>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
                  {isSolo ? (
                    <User className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Users className="w-3.5 h-3.5 text-sky-500" />
                  )}
                  <span>{isSolo ? 'Solo' : 'Multiplayer'}</span>
                </span>
                <span>·</span>
                <span
                  className={
                    city.status === 'played'
                      ? 'text-sky-600 dark:text-sky-400 font-semibold'
                      : 'text-amber-600 dark:text-amber-400 font-semibold'
                  }
                >
                  {city.status === 'played' ? 'Played' : 'New'}
                </span>
                {!isSolo && (
                  <>
                    <span>·</span>
                    <span className="font-mono-num">
                      {city.memberCount}/{city.maxPlayers} players
                    </span>
                  </>
                )}
              </div>
            </div>

            {!isSolo && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(city.inviteCode).catch(() => {});
                  setCopiedCodeId(city.id);
                  window.setTimeout(() => setCopiedCodeId(null), 1500);
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-900 text-[11px] font-mono-num font-bold text-slate-700 dark:text-amber-300 shrink-0"
                title="Copy multiplayer invite code"
              >
                {copiedCodeId === city.id ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-500" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>{city.inviteCode}</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/5 p-3">
            <div>
              <span className="text-slate-500 dark:text-slate-400 block text-[11px]">
                Population
              </span>
              <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                {city.population.toLocaleString()}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block text-[11px]">
                Treasury
              </span>
              <span className="font-mono-num font-bold text-amber-600 dark:text-amber-400">
                {formatRupees(city.treasury)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block text-[11px]">
                Total Play Time
              </span>
              <span className="font-mono-num font-semibold">
                {formatPlayTime(city.playTimeSeconds)}
              </span>
            </div>
            <div>
              <span className="text-slate-500 dark:text-slate-400 block text-[11px]">
                Last Played
              </span>
              <span className="font-semibold">{formatDate(city.lastPlayedAt)}</span>
            </div>
            <div className="col-span-2 pt-1 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Created {formatDate(city.createdAt)}</span>
              <span className="font-mono-num">v{city.saveVersion}</span>
            </div>
          </div>

          {pendingReq && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-500/40 p-2.5 text-xs space-y-2">
              <div className="font-semibold text-amber-900 dark:text-amber-200">
                Deletion pending approval ({pendingReq.requesterName})
              </div>
              <div className="text-[11px] text-amber-800 dark:text-amber-300">
                {pendingReq.votes.filter((v) => v.decision === 'approved').length}/
                {pendingReq.votes.length} other members approved
              </div>
              {pendingReq.requestedBy === profile?.id && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void onCancelMultiplayerDelete(city.id, pendingReq.id)
                  }
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-500/40 text-[11px] font-semibold"
                >
                  Cancel Request
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void onOpenWorld(city.id)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-display font-bold text-xs transition-colors"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Continue / Open World</span>
          </button>

          {(isOwner || !isSolo) && !pendingReq && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleStartDeleteClick(city)}
              className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/70 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-300 transition-colors"
              title="Delete World"
              aria-label={`Delete ${city.name}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-slate-900/65 dark:bg-slate-950/75">
      <div className="w-full max-w-5xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] text-slate-900 dark:text-slate-100">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label={copy.backToHome}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="font-display text-xl font-extrabold">
                {copy.myWorlds}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono-num font-bold text-slate-800 dark:text-slate-200">
                  {cities.length}
                </span>{' '}
                worlds created ·{' '}
                <span className="font-mono-num font-bold text-emerald-600 dark:text-emerald-400">
                  {playedCount}
                </span>{' '}
                played
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void onRefresh()}
              disabled={busy || !profile}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => setJoinOpen(true)}
              disabled={!profile}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Join Shared World</span>
            </button>

            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              disabled={!profile}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{copy.createNewWorld}</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-6 text-sm">
          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-500/40 px-4 py-3 text-xs text-rose-800 dark:text-rose-100">
              {error}
            </div>
          )}

          {/* Actionable Multiplayer Deletion Approvals for Other Members */}
          {actionableApprovals.length > 0 && (
            <div className="space-y-2.5">
              {actionableApprovals.map((req) => (
                <div
                  key={req.id}
                  className="rounded-2xl bg-amber-50 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-500/40 p-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3">
                    <Bell className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                    <div className="space-y-0.5 text-xs">
                      <div className="font-display font-bold text-sm text-amber-950 dark:text-amber-100">
                        Multiplayer Deletion Approval Requested
                      </div>
                      <p className="text-amber-900 dark:text-amber-200">
                        <strong>{req.requesterName}</strong> wants to permanently delete{' '}
                        <strong>{req.cityName}</strong>. All other members must approve.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void onRespondMultiplayerDelete(
                          req.cityId,
                          req.id,
                          'rejected'
                        )
                      }
                      className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/15 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void onRespondMultiplayerDelete(
                          req.cityId,
                          req.id,
                          'approved'
                        )
                      }
                      className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
                    >
                      Accept Deletion
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Outcome Notifications (Rejected or Deleted while offline) */}
          {nonPendingNotices.length > 0 && (
            <div className="space-y-2">
              {nonPendingNotices.map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/10 px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <span>{n.message}</span>
                  <button
                    type="button"
                    onClick={() => void onDismissNotice(n.id)}
                    className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                    aria-label="Dismiss notification"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Category Filter Tabs */}
          {cities.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: `All Worlds (${cities.length})` },
                  {
                    id: 'solo',
                    label: `${copy.soloWorlds} (${soloWorlds.length})`,
                  },
                  {
                    id: 'multiplayer',
                    label: `${copy.multiplayerWorlds} (${multiplayerWorlds.length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryTab(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                    categoryTab === tab.id
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {/* Empty State or Local Preview */}
          {!profile ? (
            <div className="rounded-3xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 p-8 text-center space-y-4">
              <Globe2 className="w-12 h-12 mx-auto text-sky-500" />
              <div className="space-y-1">
                <h2 className="font-display text-xl font-extrabold">
                  Local Stage 1 Preview Mode
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Supabase credentials are not set yet. You can still launch the Stage 1 3D starter city locally right now!
                </p>
              </div>
              {onEnterLocalStage1 && (
                <button
                  type="button"
                  onClick={onEnterLocalStage1}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Open Stage 1 Local City</span>
                </button>
              )}
            </div>
          ) : cities.length === 0 ? (
            <div className="rounded-3xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 p-10 text-center space-y-5">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                <Globe2 className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl font-extrabold">
                  Your City Building Journey Starts Here!
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                  Create your first Solo or Multiplayer world from fertile farmland, or join a friend&apos;s city with an invite code.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm shadow-md"
                >
                  <Plus className="w-4 h-4" />
                  <span>{copy.createNewWorld}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setJoinOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-sm"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Join Shared World</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-7">
              {(categoryTab === 'all' || categoryTab === 'solo') && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-extrabold tracking-wide text-slate-700 dark:text-slate-300 flex items-center gap-2">
                      <User className="w-4 h-4 text-emerald-500" />
                      <span>{copy.soloWorlds}</span>
                    </h2>
                    <span className="font-mono-num text-xs text-slate-500">
                      {soloWorlds.length}
                    </span>
                  </div>
                  {soloWorlds.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 rounded-xl bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-white/10 p-4">
                      No Solo Worlds yet. Click &ldquo;Create New World&rdquo; and choose Solo Mode.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {soloWorlds.map(renderWorldCard)}
                    </div>
                  )}
                </section>
              )}

              {(categoryTab === 'all' || categoryTab === 'multiplayer') && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-extrabold tracking-wide text-slate-700 dark:text-slate-300 flex items-center gap-2">
                      <Users className="w-4 h-4 text-sky-500" />
                      <span>{copy.multiplayerWorlds}</span>
                    </h2>
                    <span className="font-mono-num text-xs text-slate-500">
                      {multiplayerWorlds.length}
                    </span>
                  </div>
                  {multiplayerWorlds.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 rounded-xl bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-white/10 p-4">
                      No Multiplayer Worlds yet. Create a shared world for up to 3 players or join with an invite code.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {multiplayerWorlds.map(renderWorldCard)}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Create New World Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (newWorldName.trim().length < 2) return;
              await onCreateWorld(newWorldName.trim(), newWorldMode);
              setNewWorldName('');
              setCreateOpen(false);
            }}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">
                Create New World
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                World Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={newWorldName}
                onChange={(e) => setNewWorldName(e.target.value)}
                placeholder="e.g. Sunvale Republic"
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-white/15 px-3.5 py-2.5 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Select Game Mode
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setNewWorldMode('solo')}
                  className={`rounded-xl p-3 border text-left transition-colors ${
                    newWorldMode === 'solo'
                      ? 'bg-emerald-500/15 border-emerald-500 text-slate-900 dark:text-white'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-display font-bold text-xs">
                    <User className="w-4 h-4 text-emerald-500" />
                    <span>Solo Mode</span>
                  </div>
                  <p className="text-[11px] mt-1 opacity-80">
                    Private 1-player world
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setNewWorldMode('multiplayer')}
                  className={`rounded-xl p-3 border text-left transition-colors ${
                    newWorldMode === 'multiplayer'
                      ? 'bg-sky-500/15 border-sky-500 text-slate-900 dark:text-white'
                      : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-display font-bold text-xs">
                    <Users className="w-4 h-4 text-sky-500" />
                    <span>Multiplayer Mode</span>
                  </div>
                  <p className="text-[11px] mt-1 opacity-80">
                    Shared city (up to 3 players)
                  </p>
                </button>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || newWorldName.trim().length < 2}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold"
              >
                {busy ? 'Creating...' : 'Create & Launch'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Join Shared World Modal */}
      {joinOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!inviteInput.trim()) return;
              await onJoinWorld(inviteInput.trim().toUpperCase());
              setInviteInput('');
              setJoinOpen(false);
            }}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">
                Join Shared Multiplayer World
              </h3>
              <button
                type="button"
                onClick={() => setJoinOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enter the city invite code shared by a friend (maximum 3 players per multiplayer world).
            </p>
            <input
              type="text"
              required
              value={inviteInput}
              onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
              placeholder="DC-XXXXXX"
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-white/15 px-3.5 py-2.5 text-sm font-mono-num uppercase focus:outline-none focus:border-sky-500"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setJoinOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy || !inviteInput.trim()}
                className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-xs font-bold"
              >
                {busy ? 'Joining...' : 'Join World'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* A. Solo World Multi-Step Verification-Code Deletion Modal */}
      {soloDeleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-500/40 p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h3 className="font-display text-lg font-bold">
                  Delete &ldquo;{soloDeleteTarget.name}&rdquo;
                </h3>
              </div>
              <button
                type="button"
                onClick={resetSoloModal}
                disabled={soloBusy}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {soloModalError && (
              <div className="rounded-xl bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-100">
                {soloModalError}
              </div>
            )}

            {soloStep === 'warning' && (
              <div className="space-y-4 text-xs">
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  <strong>Permanent Action Warning:</strong> Deleting this world permanently erases all roads, buildings, farms, treasury, and save history. This cannot be undone.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={resetSoloModal}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold"
                  >
                    Keep World
                  </button>
                  <button
                    type="button"
                    disabled={soloBusy}
                    onClick={() => void handleGenerateSoloCode()}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold"
                  >
                    {soloBusy ? 'Generating Code...' : 'Request Verification Code'}
                  </button>
                </div>
              </div>
            )}

            {soloStep === 'code_entry' && soloChallenge && (
              <form onSubmit={handleVerifySoloCode} className="space-y-4 text-xs">
                <div className="rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/10 p-4 text-center space-y-1.5">
                  <div className="text-slate-500 dark:text-slate-400">
                    Temporary Server Verification Code
                  </div>
                  <div className="font-mono-num text-2xl font-extrabold tracking-widest text-rose-600 dark:text-rose-400 select-all">
                    {soloChallenge.code}
                  </div>
                  <div className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                    <Clock className="w-3 h-3" />
                    <span>
                      {remainingSeconds > 0
                        ? `Expires in ${Math.floor(remainingSeconds / 60)}:${String(
                            remainingSeconds % 60
                          ).padStart(2, '0')}`
                        : 'Expired — request a new code'}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Enter Exact Verification Code
                  </label>
                  <input
                    type="text"
                    required
                    value={soloCodeInput}
                    onChange={(e) => setSoloCodeInput(e.target.value.toUpperCase())}
                    placeholder="Enter code shown above"
                    className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-white/15 px-3.5 py-2.5 text-sm font-mono-num uppercase focus:outline-none focus:border-rose-500"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={resetSoloModal}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={soloBusy || !soloCodeInput.trim()}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold"
                  >
                    {soloBusy ? 'Verifying...' : 'Verify Code'}
                  </button>
                </div>
              </form>
            )}

            {soloStep === 'final_confirm' && (
              <div className="space-y-4 text-xs">
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-500/40 p-3 flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-semibold">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Verification code confirmed.</span>
                </div>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  Click the final confirmation button below to permanently delete{' '}
                  <strong>{soloDeleteTarget.name}</strong>.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={resetSoloModal}
                    disabled={soloBusy}
                    className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={soloBusy}
                    onClick={() => void handleFinalSoloDelete()}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold"
                  >
                    {soloBusy ? 'Deleting...' : 'Permanently Delete World'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* B. Multiplayer Consensus Deletion Request Modal */}
      {mpDeleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-500/40 p-6 space-y-4 shadow-2xl text-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-amber-600 dark:text-amber-400">
                <Users className="w-5 h-5 shrink-0" />
                <h3 className="font-display text-lg font-bold">
                  Request Multiplayer World Deletion
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMpDeleteTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              <strong>{mpDeleteTarget.name}</strong> has{' '}
              <strong>{mpDeleteTarget.memberCount} players</strong>. It will{' '}
              <strong>not</strong> be deleted immediately. Sending a deletion request notifies all other members — every other member must click <strong>Accept</strong> before the world is deleted. If anyone rejects, the request is cancelled.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMpDeleteTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const id = mpDeleteTarget.id;
                  setMpDeleteTarget(null);
                  await onRequestMultiplayerDelete(id);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold"
              >
                {busy ? 'Sending...' : 'Send Deletion Request'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
