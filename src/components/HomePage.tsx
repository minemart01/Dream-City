import React from 'react';
import {
  Bell,
  Play,
  Power,
  Settings,
  User,
} from 'lucide-react';
import { getUiCopy } from '../game/settings';
import type {
  AppLanguage,
  DeletionNotification,
  PlayerProfile,
} from '../game/types';
import { DreamCityLogo, PlayerAvatar } from './DreamCityLogo';

interface HomePageProps {
  profile: PlayerProfile | null;
  language: AppLanguage;
  pendingApprovalCount: number;
  notifications: DeletionNotification[];
  onStartGame: () => void;
  onOpenSettings: () => void;
  onOpenProfile: () => void;
  onOpenExit: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  profile,
  language,
  pendingApprovalCount,
  notifications,
  onStartGame,
  onOpenSettings,
  onOpenProfile,
  onOpenExit,
}) => {
  const copy = getUiCopy(language);
  const displayName = profile?.displayName || 'Local Preview Mayor';

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8 lg:p-10 pointer-events-none">
      {/* Top Bar: Logo + Player Quick Profile */}
      <div className="flex flex-wrap items-center justify-between gap-4 pointer-events-auto">
        <div className="rounded-2xl bg-white/95 dark:bg-slate-950/92 px-5 py-3 border border-slate-200 dark:border-white/10 shadow-xl">
          <DreamCityLogo
            size="md"
            subtitle="Build, Expand & Govern Together"
          />
        </div>

        <button
          type="button"
          onClick={onOpenProfile}
          className="flex items-center gap-3 rounded-2xl bg-white/95 dark:bg-slate-950/92 px-4 py-2.5 border border-slate-200 dark:border-white/10 shadow-xl hover:border-sky-400 transition-colors text-left"
        >
          <PlayerAvatar
            displayName={displayName}
            avatarColor={profile?.avatarColor || '#38bdf8'}
            avatarIcon={profile?.avatarIcon || 'city'}
            size="sm"
          />
          <div>
            <div className="font-display text-sm font-bold text-slate-900 dark:text-white leading-tight">
              {displayName}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {profile ? 'Signed In · Profile' : 'Offline Preview'}
            </div>
          </div>
        </button>
      </div>

      {/* Center / Left Game Menu Panel (Exactly 4 Primary Buttons) */}
      <div className="my-auto flex flex-col lg:flex-row items-center lg:items-end justify-between gap-6">
        <div className="pointer-events-auto w-full max-w-sm rounded-3xl bg-white/95 dark:bg-slate-950/92 border border-slate-200 dark:border-white/15 shadow-2xl p-6 sm:p-7 space-y-5">
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Main Menu
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Choose an action to launch a world or manage your profile.
            </p>
          </div>

          {notifications.length > 0 && (
            <button
              type="button"
              onClick={onStartGame}
              className="w-full flex items-center justify-between gap-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-500/40 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-amber-100 dark:hover:bg-amber-950/80"
            >
              <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-semibold">
                <Bell className="w-4 h-4 shrink-0 text-amber-500" />
                <span>
                  {pendingApprovalCount > 0
                    ? `${pendingApprovalCount} world deletion approval${
                        pendingApprovalCount > 1 ? 's' : ''
                      } waiting`
                    : `${notifications.length} world update${
                        notifications.length > 1 ? 's' : ''
                      }`}
                </span>
              </div>
              <span className="font-semibold text-amber-700 dark:text-amber-300">
                View
              </span>
            </button>
          )}

          {/* Exactly the 4 required Main Menu options */}
          <nav className="space-y-3" aria-label="Main Menu">
            <button
              type="button"
              onClick={onStartGame}
              className="w-full flex items-center justify-between gap-3 px-5 py-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-display font-extrabold text-base tracking-wide shadow-lg transition-all whitespace-nowrap"
            >
              <span className="flex items-center gap-3">
                <Play className="w-5 h-5 fill-current" />
                <span>{copy.startGame}</span>
              </span>
              {pendingApprovalCount > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-slate-950 text-amber-300 text-xs font-mono-num">
                  {pendingApprovalCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="w-full flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-display font-bold text-sm tracking-wide transition-all whitespace-nowrap"
            >
              <Settings className="w-5 h-5 text-sky-500 dark:text-sky-400" />
              <span>{copy.settings}</span>
            </button>

            <button
              type="button"
              onClick={onOpenProfile}
              className="w-full flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white font-display font-bold text-sm tracking-wide transition-all whitespace-nowrap"
            >
              <User className="w-5 h-5 text-amber-500 dark:text-amber-400" />
              <span>{copy.myProfile}</span>
            </button>

            <button
              type="button"
              onClick={onOpenExit}
              className="w-full flex items-center gap-3 px-5 py-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-950/80 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-200 font-display font-bold text-sm tracking-wide transition-all whitespace-nowrap"
            >
              <Power className="w-5 h-5 text-rose-500 dark:text-rose-400" />
              <span>{copy.exitGame}</span>
            </button>
          </nav>
        </div>

        {/* Bottom-right Subtle World Caption */}
        <div className="pointer-events-auto hidden md:block rounded-2xl bg-white/90 dark:bg-slate-950/85 border border-slate-200 dark:border-white/10 px-4 py-3 text-xs text-slate-700 dark:text-slate-300 shadow-lg max-w-xs">
          <div className="font-display font-bold text-slate-900 dark:text-white">
            Live 3D Valley Backdrop
          </div>
          <p className="text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
            Roads, bridges, farmland, river currents, and animated vehicles running in real time.
          </p>
        </div>
      </div>

      {/* Bottom Legal / Version Footer */}
      <div className="flex items-center justify-between text-xs text-slate-700 dark:text-slate-300 pointer-events-none">
        <span className="rounded-lg bg-white/85 dark:bg-slate-950/80 px-3 py-1.5 border border-slate-200 dark:border-white/10">
          Dream City · Solo & 3-Player Co-op Edition
        </span>
      </div>
    </div>
  );
};
