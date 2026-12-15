import React, { useState } from 'react';
import {
  ArrowRight,
  KeyRound,
  LogIn,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import type { ServerHealthStatus } from '../services/cityApi';
import { DreamCityLogo } from './DreamCityLogo';

interface AuthScreenProps {
  supabaseConfigured: boolean;
  serverHealth: ServerHealthStatus | null;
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
  onEnterLocalPreview?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  supabaseConfigured,
  serverHealth,
  busy,
  authError,
  authInfo,
  onLogin,
  onRegister,
  onResetPassword,
  onEnterLocalPreview,
}) => {
  const [tab, setTab] = useState<'register' | 'login' | 'reset'>('register');
  const [playerName, setPlayerName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localValidationError, setLocalValidationError] = useState<string | null>(
    null
  );

  const backendReady =
    supabaseConfigured && Boolean(serverHealth?.supabaseAdminConfigured);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalValidationError(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setLocalValidationError('Please enter your email address.');
      return;
    }

    if (tab === 'register') {
      if (playerName.trim().length < 2) {
        setLocalValidationError('Player Name must be at least 2 characters.');
        return;
      }
      if (password.length < 6) {
        setLocalValidationError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalValidationError('Password and Confirm Password do not match.');
        return;
      }
      await onRegister(trimmedEmail, password, playerName.trim());
    } else if (tab === 'login') {
      if (!password) {
        setLocalValidationError('Please enter your password.');
        return;
      }
      await onLogin(trimmedEmail, password);
    } else {
      await onResetPassword(trimmedEmail);
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 sm:p-6 overflow-y-auto bg-slate-900/65 dark:bg-slate-950/70">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 shadow-2xl">
        {/* Left Brand Showcase */}
        <div className="lg:col-span-5 bg-slate-900 text-white p-7 sm:p-8 flex flex-col justify-between gap-6 border-b lg:border-b-0 lg:border-r border-white/10">
          <div className="space-y-5">
            <DreamCityLogo
              size="lg"
              subtitle="3D Cartoon City Building Simulator"
            />
            <p className="text-sm text-slate-300 leading-relaxed">
              Start from fertile valley farmland and grow a living 3D metropolis — solo or cooperatively with up to 3 players in shared worlds.
            </p>
          </div>

          <div className="space-y-3 text-xs text-slate-300">
            <div className="rounded-xl bg-slate-950/80 border border-white/10 p-3.5">
              <div className="font-display font-bold text-white mb-1">
                Permanent Cloud Profiles & Worlds
              </div>
              <p className="text-slate-400 leading-relaxed">
                Your session stays signed in automatically across browser restarts until you choose Logout in My Profile.
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-white/10 p-3.5">
              <div className="font-display font-bold text-white mb-1">
                Solo & 3-Player Multiplayer
              </div>
              <p className="text-slate-400 leading-relaxed">
                Build private solo towns or team up in shared cities with real-time synchronization and safe consensus deletion.
              </p>
            </div>
          </div>
        </div>

        {/* Right Account Form */}
        <div className="lg:col-span-7 p-6 sm:p-8 space-y-5 text-slate-900 dark:text-slate-100">
          {/* Tabs */}
          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setLocalValidationError(null);
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'register'
                  ? 'bg-sky-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Create Account</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setLocalValidationError(null);
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'login'
                  ? 'bg-sky-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Login</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('reset');
                setLocalValidationError(null);
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                tab === 'reset'
                  ? 'bg-sky-500 text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Forgot Password</span>
            </button>
          </div>

          <div>
            <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
              {tab === 'register'
                ? 'Create Your Account'
                : tab === 'login'
                ? 'Welcome Back, Mayor'
                : 'Reset Your Password'}
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              {tab === 'register'
                ? 'Set up your Dream City player profile to create Solo and Multiplayer worlds.'
                : tab === 'login'
                ? 'Sign in with your Dream City account to continue building your worlds.'
                : 'Enter your registered email address and we will send a password recovery link.'}
            </p>
          </div>

          {!backendReady && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-500/40 p-3.5 text-xs space-y-2">
              <div className="flex items-center gap-2 font-display font-bold text-amber-900 dark:text-amber-300">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Supabase Environment Setup Required for Accounts</span>
              </div>
              <p className="text-amber-800 dark:text-slate-300 leading-relaxed">
                Configure{' '}
                <code className="font-mono-num">VITE_SUPABASE_URL</code>,{' '}
                <code className="font-mono-num">VITE_SUPABASE_ANON_KEY</code>, and{' '}
                <code className="font-mono-num">SUPABASE_SERVICE_ROLE_KEY</code>{' '}
                to enable live registration and permanent cloud saves.
              </p>
              {onEnterLocalPreview && (
                <button
                  type="button"
                  onClick={onEnterLocalPreview}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold transition-colors"
                >
                  <span>Preview Home & Stage 1 Locally</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {(localValidationError || authError) && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-500/40 px-4 py-3 text-xs text-rose-800 dark:text-rose-100">
              {localValidationError || authError}
            </div>
          )}

          {authInfo && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-500/40 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-100">
              {authInfo}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {tab === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Player Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={40}
                  value={playerName}
                  onChange={(e) => setPlayerName(e.target.value)}
                  placeholder="e.g. Mayor Aarav"
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-white/15 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="mayor@example.com"
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-white/15 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            {tab !== 'reset' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-white/15 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                />
              </div>
            )}

            {tab === 'register' && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Confirm Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-white/15 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy || !backendReady}
              className="w-full py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-200 dark:disabled:bg-slate-800 disabled:text-slate-400 dark:disabled:text-slate-500 text-slate-950 font-display font-bold text-sm transition-colors shadow-md"
            >
              {busy
                ? 'Please wait...'
                : tab === 'register'
                ? 'Create Account'
                : tab === 'login'
                ? 'Login to Dream City'
                : 'Send Password Reset Email'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
