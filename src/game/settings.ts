import type { AppLanguage, UserSettings } from './types';

export const SETTINGS_STORAGE_KEY = 'dream_city_user_settings_v1';

export const DEFAULT_USER_SETTINGS: UserSettings = {
  theme: 'dark',
  musicEnabled: true,
  sfxEnabled: true,
  graphicsQuality: 'high',
  language: 'en',
  cameraSpeed: 1,
  invertZoom: false,
};

export function loadUserSettings(): UserSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_USER_SETTINGS };
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_USER_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<UserSettings>;
    return {
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      musicEnabled:
        typeof parsed.musicEnabled === 'boolean'
          ? parsed.musicEnabled
          : DEFAULT_USER_SETTINGS.musicEnabled,
      sfxEnabled:
        typeof parsed.sfxEnabled === 'boolean'
          ? parsed.sfxEnabled
          : DEFAULT_USER_SETTINGS.sfxEnabled,
      graphicsQuality:
        parsed.graphicsQuality === 'low' ||
        parsed.graphicsQuality === 'medium' ||
        parsed.graphicsQuality === 'high'
          ? parsed.graphicsQuality
          : 'high',
      language:
        parsed.language === 'en' ||
        parsed.language === 'hi' ||
        parsed.language === 'es' ||
        parsed.language === 'fr'
          ? parsed.language
          : 'en',
      cameraSpeed:
        typeof parsed.cameraSpeed === 'number' &&
        Number.isFinite(parsed.cameraSpeed) &&
        parsed.cameraSpeed >= 0.5 &&
        parsed.cameraSpeed <= 2
          ? parsed.cameraSpeed
          : 1,
      invertZoom: Boolean(parsed.invertZoom),
    };
  } catch {
    return { ...DEFAULT_USER_SETTINGS };
  }
}

export function saveUserSettings(settings: UserSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatPlayTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  if (safe < 60) return `${safe}s`;
  const mins = Math.floor(safe / 60);
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs === 0) return `${mins}m`;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

export interface UiCopy {
  startGame: string;
  settings: string;
  myProfile: string;
  exitGame: string;
  myWorlds: string;
  soloWorlds: string;
  multiplayerWorlds: string;
  createNewWorld: string;
  backToHome: string;
}

const COPY_MAP: Record<AppLanguage, UiCopy> = {
  en: {
    startGame: 'START GAME',
    settings: 'SETTINGS',
    myProfile: 'MY PROFILE',
    exitGame: 'EXIT GAME',
    myWorlds: 'My Worlds',
    soloWorlds: 'SOLO WORLDS',
    multiplayerWorlds: 'MULTIPLAYER WORLDS',
    createNewWorld: 'Create New World',
    backToHome: 'Back to Home',
  },
  hi: {
    startGame: 'गेम शुरू करें',
    settings: 'सेटिंग्स',
    myProfile: 'मेरी प्रोफ़ाइल',
    exitGame: 'गेम से बाहर निकलें',
    myWorlds: 'मेरी दुनियाएँ',
    soloWorlds: 'सोलो दुनियाएँ',
    multiplayerWorlds: 'मल्टीप्लेयर दुनियाएँ',
    createNewWorld: 'नई दुनिया बनाएँ',
    backToHome: 'होम पर लौटें',
  },
  es: {
    startGame: 'INICIAR JUEGO',
    settings: 'AJUSTES',
    myProfile: 'MI PERFIL',
    exitGame: 'SALIR DEL JUEGO',
    myWorlds: 'Mis Mundos',
    soloWorlds: 'MUNDOS EN SOLITARIO',
    multiplayerWorlds: 'MUNDOS MULTIJUGADOR',
    createNewWorld: 'Crear Nuevo Mundo',
    backToHome: 'Volver al Inicio',
  },
  fr: {
    startGame: 'DÉMARRER LE JEU',
    settings: 'PARAMÈTRES',
    myProfile: 'MON PROFIL',
    exitGame: 'QUITTER LE JEU',
    myWorlds: 'Mes Mondes',
    soloWorlds: 'MONDES SOLO',
    multiplayerWorlds: 'MONDES MULTIJOUEUR',
    createNewWorld: 'Créer un Nouveau Monde',
    backToHome: "Retour à l'Accueil",
  },
};

export function getUiCopy(lang: AppLanguage): UiCopy {
  return COPY_MAP[lang] || COPY_MAP.en;
}
