import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Globe2,
  KeyRound,
  LogOut,
  Mail,
  Save,
  Settings,
  User,
  Users,
} from 'lucide-react';
import {
  ALLOWED_AVATAR_ICONS,
  ALLOWED_AVATAR_PALETTE,
} from '../game/deletionLogic';
import { formatPlayTime } from '../game/settings';
import type {
  AvatarIconId,
  CitySummary,
  PlayerProfile,
} from '../game/types';
import { PlayerAvatar } from './DreamCityLogo';

interface ProfileScreenProps {
  profile: PlayerProfile | null;
  myCities: CitySummary[];
  busy: boolean;
  authError: string | null;
  authInfo: string | null;
  onUpdateProfile: (opts: {
    displayName?: string;
    avatarColor?: string;
    avatarIcon?: AvatarIconId;
  }) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  onOpenSettings: () => void;
  onLogout: () => Promise<void>;
  onBack: () => void;
}

function formatDate(iso?: string): string {
  if (!iso) return 'Not available';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not available';
  return d.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  profile,
  myCities,
  busy,
  authError,
  authInfo,
  onUpdateProfile,
  onResetPassword,
  onOpenSettings,
  onLogout,
  onBack,
}) => {
  const [nameDraft, setNameDraft] = useState(profile?.displayName || '');
  const [colorDraft, setColorDraft] = useState(
    profile?.avatarColor || '#38bdf8'
  );
  const [iconDraft, setIconDraft] = useState<AvatarIconId>(
    profile?.avatarIcon || 'city'
  );
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setNameDraft(profile.displayName);
    setColorDraft(profile.avatarColor);
    setIconDraft(profile.avatarIcon || 'city');
  }, [profile]);

  const soloCount = myCities.filter((c) => c.gameMode === 'solo').length;
  const multiplayerCount = myCities.filter(
    (c) => c.gameMode === 'multiplayer'
  ).length;
  const totalWorldSeconds = myCities.reduce(
    (acc, c) => acc + (c.playTimeSeconds || 0),
    0
  );
  const displayTotalPlayTime = Math.max(
    profile?.totalPlayTimeSeconds || 0,
    totalWorldSeconds
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    await onUpdateProfile({
      displayName: nameDraft.trim() || profile.displayName,
      avatarColor: colorDraft,
      avatarIcon: iconDraft,
    });
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-slate-900/65 dark:bg-slate-950/75">
      <div className="w-full max-w-3xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] text-slate-900 dark:text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-white/10">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Back to Home"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="font-display text-xl font-extrabold">My Profile</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Account overview, player identity, and world statistics
              </p>
            </div>
          </div>

          {profile && (
            <button
              type="button"
              onClick={() => setConfirmLogoutOpen(true)}
              disabled={busy}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/80 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-200 text-xs font-bold transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          )}
        </div>

        <div className="p-6 overflow-y-auto space-y-6 text-sm">
          {authError && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-500/40 px-4 py-3 text-xs text-rose-800 dark:text-rose-100">
              {authError}
            </div>
          )}
          {authInfo && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-500/40 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-100">
              {authInfo}
            </div>
          )}

          {!profile ? (
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-white/10 p-6 text-center space-y-3">
              <User className="w-10 h-10 mx-auto text-slate-400" />
              <h2 className="font-display text-lg font-bold">
                Offline Local Preview
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Configure Supabase credentials to create an authenticated profile, save worlds permanently, and view lifetime stats.
              </p>
            </div>
          ) : (
            <>
              {/* Profile Card */}
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-white/10 p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <PlayerAvatar
                    displayName={nameDraft || profile.displayName}
                    avatarColor={colorDraft}
                    avatarIcon={iconDraft}
                    size="lg"
                  />
                  <div className="space-y-1">
                    <h2 className="font-display text-xl font-extrabold">
                      {profile.displayName}
                    </h2>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="w-3.5 h-3.5" />
                        <span>{profile.email}</span>
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Joined {formatDate(profile.createdAt)}</span>
                      </span>
                    </div>
                  </div>
                </div>
                <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                  ID: {profile.id.slice(0, 8)}...
                </span>
              </div>

              {/* Career Statistics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-white/10 p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <Globe2 className="w-3.5 h-3.5 text-sky-500" />
                    <span>Total Worlds</span>
                  </div>
                  <div className="font-mono-num text-2xl font-bold">
                    {myCities.length}
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-white/10 p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <User className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Solo Worlds</span>
                  </div>
                  <div className="font-mono-num text-2xl font-bold">
                    {soloCount}
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-white/10 p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <Users className="w-3.5 h-3.5 text-amber-500" />
                    <span>Multiplayer</span>
                  </div>
                  <div className="font-mono-num text-2xl font-bold">
                    {multiplayerCount}
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-white/10 p-4 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <Clock className="w-3.5 h-3.5 text-rose-500" />
                    <span>Play Time</span>
                  </div>
                  <div className="font-mono-num text-2xl font-bold">
                    {formatPlayTime(displayTotalPlayTime)}
                  </div>
                </div>
              </div>

              {/* Edit Avatar & Player Name */}
              <form
                onSubmit={handleSaveProfile}
                className="rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-white/10 p-5 space-y-4"
              >
                <div className="font-display font-bold text-base">
                  Customize Player Profile
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                      Player Name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={40}
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/15 px-3.5 py-2 text-sm focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                      Avatar Badge Color
                    </label>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {ALLOWED_AVATAR_PALETTE.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => setColorDraft(hex)}
                          className={`w-7 h-7 rounded-lg transition-transform ${
                            colorDraft === hex
                              ? 'ring-2 ring-slate-900 dark:ring-white scale-110'
                              : 'opacity-80 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: hex }}
                          aria-label={`Select color ${hex}`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                    Avatar Emblem
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {ALLOWED_AVATAR_ICONS.map((icon) => (
                      <button
                        key={icon}
                        type="button"
                        onClick={() => setIconDraft(icon)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize border transition-colors ${
                          iconDraft === icon
                            ? 'bg-sky-500 text-slate-950 border-sky-500'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {icon}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-white/10">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        profile.email && void onResetPassword(profile.email)
                      }
                      disabled={busy || !profile.email}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition-colors"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Send Password Reset Email</span>
                    </button>
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition-colors"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>Account Settings</span>
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={busy || nameDraft.trim().length < 2}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Profile</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Logout Confirmation Modal */}
      {confirmLogoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 p-6 space-y-4 shadow-2xl">
            <h3 className="font-display text-lg font-bold">
              Confirm Logout
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Signing out returns you to the Account Screen. All of your Solo and Multiplayer worlds and saved progress remain safely stored in your account.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmLogoutOpen(false)}
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold"
              >
                Stay Signed In
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setConfirmLogoutOpen(false);
                  await onLogout();
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
              >
                {busy ? 'Signing out...' : 'Confirm Logout'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
