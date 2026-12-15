import React from 'react';
import {
  Building2,
  Compass,
  Crown,
  Landmark,
  Tractor,
  Trees,
} from 'lucide-react';
import type { AvatarIconId } from '../game/types';

interface DreamCityLogoProps {
  size?: 'sm' | 'md' | 'lg';
  subtitle?: string;
}

export const DreamCityLogo: React.FC<DreamCityLogoProps> = ({
  size = 'md',
  subtitle,
}) => {
  const iconDim =
    size === 'lg' ? 'w-14 h-14' : size === 'sm' ? 'w-9 h-9' : 'w-11 h-11';
  const titleCls =
    size === 'lg'
      ? 'text-3xl sm:text-4xl'
      : size === 'sm'
      ? 'text-lg'
      : 'text-2xl sm:text-3xl';

  return (
    <div className="inline-flex items-center gap-3.5 select-none">
      <div
        className={`${iconDim} rounded-2xl bg-gradient-to-br from-sky-400 via-emerald-400 to-amber-300 p-0.5 shadow-lg shrink-0`}
      >
        <div className="w-full h-full rounded-[14px] bg-slate-950 flex items-center justify-center">
          <svg
            viewBox="0 0 48 48"
            className="w-4/5 h-4/5"
            fill="none"
            aria-hidden="true"
          >
            {/* Sun */}
            <circle cx="37" cy="11" r="4.5" fill="#fbbf24" />
            {/* Skyscraper */}
            <rect x="19" y="9" width="11" height="27" rx="2" fill="#38bdf8" />
            <rect x="22" y="13" width="2" height="3" rx="0.5" fill="#0f172a" />
            <rect x="26" y="13" width="2" height="3" rx="0.5" fill="#0f172a" />
            <rect x="22" y="19" width="2" height="3" rx="0.5" fill="#0f172a" />
            <rect x="26" y="19" width="2" height="3" rx="0.5" fill="#0f172a" />
            <rect x="22" y="25" width="2" height="3" rx="0.5" fill="#0f172a" />
            <rect x="26" y="25" width="2" height="3" rx="0.5" fill="#0f172a" />
            {/* Left cottage / town building */}
            <rect x="7" y="20" width="10" height="16" rx="1.5" fill="#34d399" />
            <path d="M6 21L12 14L18 21H6Z" fill="#f59e0b" />
            {/* Right shop */}
            <rect x="32" y="22" width="9" height="14" rx="1.5" fill="#fb7185" />
            {/* Ground / road */}
            <rect x="4" y="36" width="40" height="5" rx="2.5" fill="#334155" />
            <rect x="10" y="38" width="6" height="1.4" rx="0.7" fill="#fbbf24" />
            <rect x="21" y="38" width="6" height="1.4" rx="0.7" fill="#fbbf24" />
            <rect x="32" y="38" width="6" height="1.4" rx="0.7" fill="#fbbf24" />
          </svg>
        </div>
      </div>

      <div className="leading-tight">
        <div
          className={`font-display font-extrabold tracking-tight text-slate-900 dark:text-white ${titleCls}`}
        >
          DREAM <span className="text-sky-500 dark:text-sky-400">CITY</span>
        </div>
        {subtitle && (
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-0.5">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
};

export const PlayerAvatar: React.FC<{
  displayName: string;
  avatarColor: string;
  avatarIcon?: AvatarIconId;
  size?: 'sm' | 'md' | 'lg';
}> = ({ displayName, avatarColor, avatarIcon = 'city', size = 'md' }) => {
  const dim =
    size === 'lg'
      ? 'w-16 h-16 rounded-2xl'
      : size === 'sm'
      ? 'w-8 h-8 rounded-lg'
      : 'w-11 h-11 rounded-xl';
  const iconDim =
    size === 'lg' ? 'w-7 h-7' : size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';

  const Icon =
    avatarIcon === 'crown'
      ? Crown
      : avatarIcon === 'trees'
      ? Trees
      : avatarIcon === 'tractor'
      ? Tractor
      : avatarIcon === 'building'
      ? Building2
      : avatarIcon === 'compass'
      ? Compass
      : Landmark;

  return (
    <div
      className={`${dim} flex items-center justify-center text-slate-950 font-bold shrink-0 shadow-sm`}
      style={{ backgroundColor: avatarColor || '#38bdf8' }}
      title={displayName}
    >
      <Icon className={iconDim} />
    </div>
  );
};
