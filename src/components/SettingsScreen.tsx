import React from 'react';
import {
  ArrowLeft,
  Camera,
  Globe,
  Monitor,
  Moon,
  Music,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { getUiCopy } from '../game/settings';
import type {
  AppLanguage,
  GraphicsQuality,
  UserSettings,
} from '../game/types';

interface SettingsScreenProps {
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onBack: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  onUpdateSettings,
  onBack,
}) => {
  const copy = getUiCopy(settings.language);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-slate-900/65 dark:bg-slate-950/75">
      <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] text-slate-900 dark:text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-white/10">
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
                {copy.settings}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Preferences are saved automatically across sessions.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-xs transition-colors"
          >
            Done
          </button>
        </div>

        {/* Settings List */}
        <div className="p-6 overflow-y-auto space-y-4 text-sm">
          {/* Theme Mode */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-white/10 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {settings.theme === 'dark' ? (
                <Moon className="w-5 h-5 text-sky-400" />
              ) : (
                <Sun className="w-5 h-5 text-amber-500" />
              )}
              <div>
                <div className="font-display font-bold">Display Theme</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Switch Home Page & menus between Light and Dark mode.
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200 dark:bg-slate-900">
              {(['light', 'dark'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: mode })}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors ${
                    settings.theme === mode
                      ? 'bg-white dark:bg-sky-500 text-slate-950 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {mode} Mode
                </button>
              ))}
            </div>
          </div>

          {/* Audio Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-white/10 p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Music className="w-5 h-5 text-emerald-500" />
                <div>
                  <div className="font-display font-bold">Background Music</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Ambient soundtrack
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ musicEnabled: !settings.musicEnabled })
                }
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  settings.musicEnabled
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {settings.musicEnabled ? 'On' : 'Off'}
              </button>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-white/10 p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {settings.sfxEnabled ? (
                  <Volume2 className="w-5 h-5 text-sky-500" />
                ) : (
                  <VolumeX className="w-5 h-5 text-slate-400" />
                )}
                <div>
                  <div className="font-display font-bold">Sound Effects</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Build & demolish audio
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ sfxEnabled: !settings.sfxEnabled })
                }
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  settings.sfxEnabled
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {settings.sfxEnabled ? 'On' : 'Off'}
              </button>
            </div>
          </div>

          {/* Graphics Quality */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-white/10 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Monitor className="w-5 h-5 text-amber-500" />
              <div>
                <div className="font-display font-bold">Graphics Quality</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Adjusts 3D pixel density and dynamic sun shadows.
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200 dark:bg-slate-900">
              {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onUpdateSettings({ graphicsQuality: q })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors ${
                    settings.graphicsQuality === q
                      ? 'bg-white dark:bg-amber-400 text-slate-950 shadow-sm'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Language Selection */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-white/10 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Globe className="w-5 h-5 text-indigo-500" />
              <div>
                <div className="font-display font-bold">Language</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Menu and navigation language preference.
                </div>
              </div>
            </div>
            <select
              value={settings.language}
              onChange={(e) =>
                onUpdateSettings({ language: e.target.value as AppLanguage })
              }
              aria-label="Language selection"
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-white/15 px-3 py-2 text-xs font-semibold focus:outline-none focus:border-sky-500"
            >
              <option value="en">English</option>
              <option value="hi">हिन्दी (Hindi)</option>
              <option value="es">Español</option>
              <option value="fr">Français</option>
            </select>
          </div>

          {/* Camera Control Preferences */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/80 border border-slate-200 dark:border-white/10 p-4 space-y-4">
            <div className="flex items-center gap-3">
              <Camera className="w-5 h-5 text-rose-500" />
              <div>
                <div className="font-display font-bold">Camera Controls</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Tune pan/rotation speed and zoom direction inside 3D worlds.
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Pan & Orbit Speed ({settings.cameraSpeed.toFixed(1)}×)
              </span>
              <div className="flex items-center gap-1.5">
                {[0.6, 1.0, 1.5].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => onUpdateSettings({ cameraSpeed: spd })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      Math.abs(settings.cameraSpeed - spd) < 0.05
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {spd === 0.6 ? 'Slow' : spd === 1.0 ? 'Normal' : 'Fast'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Invert Scroll Zoom Direction
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ invertZoom: !settings.invertZoom })
                }
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                  settings.invertZoom
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {settings.invertZoom ? 'Inverted' : 'Standard'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
