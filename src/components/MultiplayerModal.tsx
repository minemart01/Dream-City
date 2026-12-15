import React, { useState } from 'react';
import {
  Check,
  Copy,
  Database,
  History,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { formatRupees } from '../game/catalog';
import type {
  CityMemberInfo,
  CitySaveLogEntry,
  CitySummary,
  PersistentCitySession,
  PlayerProfile,
  SaveSyncStatus,
} from '../game/types';
import type { ServerHealthStatus } from '../services/cityApi';

interface MultiplayerModalProps {
  open: boolean;
  onClose: () => void;
  supabaseConfigured: boolean;
  serverHealth: ServerHealthStatus | null;
  profile: PlayerProfile | null;
  myCities: CitySummary[];
  activeCity: PersistentCitySession | null;
  liveMembers: CityMemberInfo[];
  saveStatus: SaveSyncStatus;
  lastSaveError: string | null;
  lastSavedAt: string | null;
  pendingCount: number;
  busy: boolean;
  authError: string | null;
  authInfo: string | null;
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (
    email: string,
    password: string,
    displayName: string
  ) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  onLogout: () => Promise<void>;
  onUpdateDisplayName: (displayName: string) => Promise<void>;
  onRefreshCities: () => Promise<void>;
  onCreateCity: (name: string) => Promise<void>;
  onJoinCity: (inviteCode: string) => Promise<void>;
  onOpenCity: (cityId: string) => Promise<void>;
  onManualSave: () => Promise<void>;
  onExitToLobby: () => Promise<void>;
  onLeaveCityPermanently: () => Promise<void>;
}

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  open,
  onClose,
  supabaseConfigured,
  serverHealth,
  profile,
  myCities,
  activeCity,
  liveMembers,
  saveStatus,
  lastSaveError,
  lastSavedAt,
  pendingCount,
  busy,
  authError,
  authInfo,
  onLogin,
  onRegister,
  onResetPassword,
  onLogout,
  onUpdateDisplayName,
  onRefreshCities,
  onCreateCity,
  onJoinCity,
  onOpenCity,
  onManualSave,
  onExitToLobby,
  onLeaveCityPermanently,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'register' | 'reset'>(
    'login'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');

  const [newCityName, setNewCityName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [editingName, setEditingName] = useState(profile?.displayName || '');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmPermanentLeave, setConfirmPermanentLeave] = useState(false);

  if (!open) return null;

  const backendReady =
    supabaseConfigured && Boolean(serverHealth?.supabaseAdminConfigured);

  const handleCopy = (val: string, key: string) => {
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authTab === 'login') {
      await onLogin(email.trim(), password);
    } else if (authTab === 'register') {
      await onRegister(email.trim(), password, displayName.trim());
    } else {
      await onResetPassword(email.trim());
    }
  };

  const membersToDisplay =
    liveMembers.length > 0 ? liveMembers : activeCity?.members || [];
  const logsToDisplay: CitySaveLogEntry[] = activeCity?.recentLogs || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
      <div className="w-full max-w-3xl rounded-2xl bg-slate-900 border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 bg-slate-950 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Users className="w-5 h-5 text-sky-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Dream City Multiplayer & Cloud Save
              </h2>
              <p className="text-xs text-slate-400">
                Up to 3 players per shared city · Permanent Supabase PostgreSQL storage
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close multiplayer panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6 text-sm text-slate-200">
          {/* Missing Supabase Configuration Notice */}
          {!backendReady && (
            <div className="rounded-xl bg-amber-950/50 border border-amber-500/40 p-4 space-y-2.5 text-xs">
              <div className="flex items-center gap-2 font-display font-bold text-amber-300 text-sm">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Supabase Configuration Required for Cloud Save & Multiplayer</span>
              </div>
              <p className="text-slate-300 leading-relaxed">
                Stage 1 3D gameplay works locally right now, but player accounts, permanent saves, and 3-player multiplayer require your Supabase project credentials and SQL migration.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div className="rounded-lg bg-slate-950/80 p-2.5 border border-white/10">
                  <div className="font-semibold text-white mb-1">
                    Environment Variables
                  </div>
                  <p className="font-mono-num text-[11px] text-slate-300">
                    VITE_SUPABASE_URL ({supabaseConfigured ? 'Set' : 'Missing'})
                  </p>
                  <p className="font-mono-num text-[11px] text-slate-300">
                    VITE_SUPABASE_ANON_KEY ({supabaseConfigured ? 'Set' : 'Missing'})
                  </p>
                  <p className="font-mono-num text-[11px] text-slate-300">
                    SUPABASE_SERVICE_ROLE_KEY (
                    {serverHealth?.supabaseAdminConfigured ? 'Set' : 'Missing'})
                  </p>
                </div>
                <div className="rounded-lg bg-slate-950/80 p-2.5 border border-white/10">
                  <div className="font-semibold text-white mb-1">
                    Database Migration
                  </div>
                  <p className="text-slate-300">
                    Run <span className="font-mono-num text-sky-300">supabase/migrations/001_dream_city_stage2.sql</span> in your Supabase SQL Editor to create tables, triggers, RLS policies, and Realtime publications.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Feedback messages */}
          {authError && (
            <div className="rounded-xl bg-rose-950/70 border border-rose-500/40 px-4 py-3 text-xs text-rose-100">
              {authError}
            </div>
          )}
          {authInfo && (
            <div className="rounded-xl bg-emerald-950/70 border border-emerald-500/40 px-4 py-3 text-xs text-emerald-100">
              {authInfo}
            </div>
          )}

          {/* CASE 1: Not Signed In -> Auth Screen */}
          {!profile ? (
            <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
              <div className="md:col-span-3 space-y-4">
                <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950 border border-white/10">
                  {(
                    [
                      { id: 'login', label: 'Sign In' },
                      { id: 'register', label: 'Create Account' },
                      { id: 'reset', label: 'Reset Password' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setAuthTab(t.id)}
                      className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                        authTab === t.id
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleAuthSubmit} className="space-y-3">
                  {authTab === 'register' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Player Display Name
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={40}
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g. Mayor Aarav"
                        className="w-full rounded-lg bg-slate-950 border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="mayor@example.com"
                      className="w-full rounded-lg bg-slate-950 border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
                    />
                  </div>

                  {authTab !== 'reset' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="w-full rounded-lg bg-slate-950 border border-white/15 px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-400"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy || !backendReady}
                    className="w-full py-2.5 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-sm transition-colors"
                  >
                    {busy
                      ? 'Working...'
                      : authTab === 'login'
                      ? 'Sign In to Dream City'
                      : authTab === 'register'
                      ? 'Register Player Account'
                      : 'Send Password Reset Email'}
                  </button>
                </form>
              </div>

              <div className="md:col-span-2 rounded-xl bg-slate-950/75 border border-white/10 p-4 space-y-3 text-xs">
                <h3 className="font-display font-bold text-white text-sm">
                  How Shared Cities Work
                </h3>
                <p className="text-slate-300 leading-relaxed">
                  Create a shared city and invite up to 2 friends using your city invite code (3 players total).
                </p>
                <p className="text-slate-300 leading-relaxed">
                  Every road, building, farm, land expansion, and treasury change is validated on the server and saved in PostgreSQL.
                </p>
                <p className="text-slate-300 leading-relaxed">
                  Players can go offline and return anytime to resume the latest saved city.
                </p>
              </div>
            </div>
          ) : (
            /* CASE 2: Signed In -> Profile + Active City or Lobby */
            <div className="space-y-6">
              {/* Player Profile Bar */}
              <div className="rounded-xl bg-slate-950/80 border border-white/10 p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center font-display font-bold text-slate-950 shrink-0"
                    style={{ backgroundColor: profile.avatarColor }}
                  >
                    {profile.displayName.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-display font-bold text-white">
                        {profile.displayName}
                      </span>
                      <span className="text-xs text-emerald-400 font-medium">
                        Online
                      </span>
                    </div>
                    <div className="text-xs text-slate-400">
                      <span>{profile.email}</span>
                      <span className="mx-1.5">·</span>
                      <span className="font-mono-num">
                        ID: {profile.id.slice(0, 8)}...
                      </span>
                      <span className="mx-1.5">·</span>
                      <span className="font-mono-num">
                        {profile.totalActions} saved actions
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      placeholder={profile.displayName}
                      maxLength={40}
                      className="w-36 rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-sky-400"
                      aria-label="Update display name"
                    />
                    <button
                      type="button"
                      disabled={busy || !editingName.trim()}
                      onClick={() => onUpdateDisplayName(editingName.trim())}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-xs font-medium text-white transition-colors"
                    >
                      Save Name
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={onLogout}
                    disabled={busy}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/30 text-xs font-medium text-rose-200 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>

              {/* Active Shared City Management */}
              {activeCity ? (
                <div className="space-y-5">
                  <div className="rounded-xl bg-slate-950/75 border border-sky-500/30 p-4 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <h3 className="font-display text-base font-bold text-white">
                            {activeCity.world.cityName}
                          </h3>
                          <span className="font-mono-num text-xs text-sky-300">
                            Save v{activeCity.saveVersion}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-1">
                          <span>Invite Code:</span>
                          <span className="font-mono-num font-bold text-amber-300">
                            {activeCity.inviteCode}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(activeCity.inviteCode, 'invite')
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                          >
                            {copiedKey === 'invite' ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                          <span>·</span>
                          <span>
                            Last saved: {formatTimestamp(lastSavedAt || activeCity.updatedAt)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={onManualSave}
                          disabled={busy || saveStatus === 'saving'}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 text-xs font-semibold transition-colors"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>
                            {saveStatus === 'saving' ? 'Saving...' : 'Save Now'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={onExitToLobby}
                          disabled={busy}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors"
                        >
                          Switch / Lobby
                        </button>

                        {!confirmPermanentLeave ? (
                          <button
                            type="button"
                            onClick={() => setConfirmPermanentLeave(true)}
                            className="px-3 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/30 text-xs font-medium text-rose-200 transition-colors"
                          >
                            Leave Group
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              setConfirmPermanentLeave(false);
                              await onLeaveCityPermanently();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white transition-colors"
                          >
                            Confirm Leave Permanently
                          </button>
                        )}
                      </div>
                    </div>

                    {(saveStatus === 'offline' || saveStatus === 'error') && (
                      <div className="rounded-lg bg-rose-950/70 border border-rose-500/40 px-3 py-2 text-xs text-rose-100 flex items-center justify-between gap-3">
                        <span>
                          {lastSaveError ||
                            'Connection interrupted. Pending changes are queued locally and not yet saved to Supabase.'}{' '}
                          {pendingCount > 0 ? `(${pendingCount} queued)` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={onManualSave}
                          className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold shrink-0"
                        >
                          Retry Save
                        </button>
                      </div>
                    )}

                    {/* 3-Player Roster */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-display font-semibold text-white">
                          Shared City Team ({membersToDisplay.length} / 3 Players)
                        </span>
                        <span className="text-slate-400">
                          Maximum 3 players per city
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {[0, 1, 2].map((slotIdx) => {
                          const member = membersToDisplay[slotIdx];
                          if (!member) {
                            return (
                              <div
                                key={`empty_${slotIdx}`}
                                className="rounded-lg border border-dashed border-white/15 bg-slate-900/50 p-3 flex flex-col justify-center text-xs text-slate-500"
                              >
                                <span className="font-medium text-slate-400">
                                  Open Player Slot
                                </span>
                                <span className="text-[11px] mt-0.5">
                                  Share code {activeCity.inviteCode}
                                </span>
                              </div>
                            );
                          }
                          return (
                            <div
                              key={member.playerId}
                              className="rounded-lg border border-white/10 bg-slate-900 p-3 flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className="w-7 h-7 rounded-lg flex items-center justify-center font-bold text-slate-950 shrink-0"
                                  style={{ backgroundColor: member.avatarColor }}
                                >
                                  {member.displayName.slice(0, 2).toUpperCase()}
                                </span>
                                <div className="min-w-0">
                                  <div className="font-semibold text-white truncate">
                                    {member.displayName}
                                  </div>
                                  <div className="text-[11px] text-slate-400 capitalize">
                                    {member.role}
                                  </div>
                                </div>
                              </div>
                              <span
                                className={`text-[11px] font-semibold shrink-0 ${
                                  member.isOnline
                                    ? 'text-emerald-400'
                                    : 'text-slate-500'
                                }`}
                              >
                                {member.isOnline ? 'Online' : 'Offline'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Recent Save History */}
                  <div className="rounded-xl bg-slate-950/70 border border-white/10 p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-display font-semibold text-white">
                      <History className="w-4 h-4 text-slate-400" />
                      <span>Recent Permanent Save Log</span>
                    </div>
                    {logsToDisplay.length === 0 ? (
                      <p className="text-xs text-slate-400">No saved actions yet.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                        {logsToDisplay.map((log) => (
                          <div
                            key={log.id}
                            className="flex items-center justify-between gap-3 text-xs py-1 border-b border-white/5 last:border-0"
                          >
                            <div className="min-w-0">
                              <span className="font-mono-num text-sky-400 mr-2">
                                v{log.saveVersion}
                              </span>
                              <span className="font-medium text-white mr-1.5">
                                {log.playerName || 'Mayor'}:
                              </span>
                              <span className="text-slate-300">{log.summary}</span>
                            </div>
                            <span className="text-[11px] text-slate-500 whitespace-nowrap shrink-0">
                              {formatTimestamp(log.createdAt)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* Multiplayer Lobby: Create City, Join Shared City, or Resume Existing City */
                <div className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Create Shared City */}
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!newCityName.trim()) return;
                        await onCreateCity(newCityName.trim());
                        setNewCityName('');
                      }}
                      className="rounded-xl bg-slate-950/80 border border-white/10 p-4 space-y-3"
                    >
                      <div className="flex items-center gap-2 font-display font-bold text-white">
                        <Plus className="w-4 h-4 text-emerald-400" />
                        <span>Create New Shared City</span>
                      </div>
                      <p className="text-xs text-slate-400">
                        Start a new valley with farmland and a small settlement for up to 3 players.
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          required
                          minLength={2}
                          maxLength={60}
                          value={newCityName}
                          onChange={(e) => setNewCityName(e.target.value)}
                          placeholder="e.g. Emerald Valley"
                          className="flex-1 rounded-lg bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400"
                        />
                        <button
                          type="submit"
                          disabled={busy || newCityName.trim().length < 2}
                          className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-xs whitespace-nowrap transition-colors"
                        >
                          Create City
                        </button>
                      </div>
                    </form>

                    {/* Join Shared City */}
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!inviteCode.trim()) return;
                        await onJoinCity(inviteCode.trim().toUpperCase());
                        setInviteCode('');
                      }}
                      className="rounded-xl bg-slate-950/80 border border-white/10 p-4 space-y-3"
                    >
                      <div className="flex items-center gap-2 font-display font-bold text-white">
                        <UserPlus className="w-4 h-4 text-sky-400" />
                        <span>Join Shared City</span>
                      </div>
                      <p className="text-xs text-slate-400">
                        Enter a friend&apos;s city invite code (e.g. DC-7K2M9A). Maximum 3 players per city.
                      </p>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          required
                          value={inviteCode}
                          onChange={(e) =>
                            setInviteCode(e.target.value.toUpperCase())
                          }
                          placeholder="DC-XXXXXX"
                          className="flex-1 rounded-lg bg-slate-900 border border-white/15 px-3 py-2 text-xs font-mono-num uppercase text-white focus:outline-none focus:border-sky-400"
                        />
                        <button
                          type="submit"
                          disabled={busy || !inviteCode.trim()}
                          className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold text-xs whitespace-nowrap transition-colors"
                        >
                          Join City
                        </button>
                      </div>
                    </form>
                  </div>

                  {/* Saved Cities List */}
                  <div className="rounded-xl bg-slate-950/70 border border-white/10 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-display font-bold text-white text-sm">
                        <Database className="w-4 h-4 text-amber-400" />
                        <span>Your Saved Shared Cities</span>
                      </div>
                      <button
                        type="button"
                        onClick={onRefreshCities}
                        disabled={busy}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Refresh</span>
                      </button>
                    </div>

                    {myCities.length === 0 ? (
                      <p className="text-xs text-slate-400 py-2">
                        You have not joined any saved cities yet. Create a city or join one using an invite code above.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {myCities.map((c) => (
                          <div
                            key={c.id}
                            className="rounded-xl bg-slate-900 border border-white/10 p-3.5 flex flex-col justify-between gap-3"
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-display font-bold text-white truncate">
                                  {c.name}
                                </span>
                                <span className="font-mono-num text-xs text-sky-300">
                                  {c.memberCount}/{c.maxPlayers} players
                                </span>
                              </div>
                              <div className="text-xs text-slate-400 mt-1 space-y-0.5">
                                <p>
                                  Code:{' '}
                                  <span className="font-mono-num text-amber-300">
                                    {c.inviteCode}
                                  </span>{' '}
                                  · Save v{c.saveVersion}
                                </p>
                                <p className="font-mono-num">
                                  {formatRupees(c.treasury)} · Pop {c.population} ·{' '}
                                  {c.unlockedRadius * 2}×{c.unlockedRadius * 2}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  Updated {formatTimestamp(c.updatedAt)}
                                </p>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => onOpenCity(c.id)}
                              disabled={busy}
                              className="w-full py-2 px-3 rounded-lg bg-white hover:bg-slate-200 text-slate-950 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Load & Play City</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
