export type ThemeMode = 'light' | 'dark' | 'system';

export type AccentColorId =
  | 'crimson'
  | 'violet'
  | 'ocean'
  | 'emerald'
  | 'amber'
  | 'coral'
  | 'aurora'
  | 'teal'
  | 'gold'
  | 'royal'
  | 'cherry'
  | 'obsidian';

export interface AccentColorPreset {
  id: AccentColorId;
  label: string;
  hex: string;
  hoverHex: string;
  minLevel?: number;
}

export const ACCENT_COLOR_PRESETS: AccentColorPreset[] = [
  { id: 'crimson', label: 'Carmesim', hex: '#E11D48', hoverHex: '#BE123C' },
  { id: 'violet', label: 'Violeta', hex: '#7C3AED', hoverHex: '#6D28D9' },
  { id: 'ocean', label: 'Oceano', hex: '#0284C7', hoverHex: '#0369A1' },
  { id: 'emerald', label: 'Esmeralda', hex: '#059669', hoverHex: '#047857' },
  { id: 'amber', label: 'Âmbar', hex: '#D97706', hoverHex: '#B45309' },
  { id: 'coral', label: 'Coral', hex: '#EA580C', hoverHex: '#C2410C' },
  { id: 'aurora', label: 'Rosa Aurora', hex: '#DB2777', hoverHex: '#BE185D', minLevel: 2 },
  { id: 'teal', label: 'Turquesa Neon', hex: '#0891B2', hoverHex: '#0E7490', minLevel: 3 },
  { id: 'gold', label: 'Dourado Real', hex: '#CA8A04', hoverHex: '#A16207', minLevel: 4 },
  { id: 'royal', label: 'Meia-Noite', hex: '#4F46E5', hoverHex: '#4338CA', minLevel: 5 },
  { id: 'cherry', label: 'Cereja Intensa', hex: '#9F1239', hoverHex: '#881337', minLevel: 6 },
  { id: 'obsidian', label: 'Obsidiana Neon', hex: '#7E22CE', hoverHex: '#6B21A8', minLevel: 7 },
];

export type ProfileBannerId = 'none' | 'sunset' | 'aurora' | 'gold' | 'obsidian';

export interface ProfileBannerPreset {
  id: ProfileBannerId;
  label: string;
  minLevel: number;
  gradientClass: string;
  previewCss: string;
}

export const PROFILE_BANNER_PRESETS: ProfileBannerPreset[] = [
  {
    id: 'none',
    label: 'Clássico',
    minLevel: 1,
    gradientClass: '',
    previewCss: 'linear-gradient(135deg, #F3F4F6 0%, #E5E7EB 100%)',
  },
  {
    id: 'sunset',
    label: 'Pôr do Sol',
    minLevel: 3,
    gradientClass: 'bg-gradient-to-r from-[#FF5E7E] via-[#F97316] to-[#F59E0B]',
    previewCss: 'linear-gradient(135deg, #FF5E7E 0%, #F97316 55%, #F59E0B 100%)',
  },
  {
    id: 'aurora',
    label: 'Aurora Violeta',
    minLevel: 5,
    gradientClass: 'bg-gradient-to-r from-[#7C3AED] via-[#DB2777] to-[#06B6D4]',
    previewCss: 'linear-gradient(135deg, #7C3AED 0%, #DB2777 50%, #06B6D4 100%)',
  },
  {
    id: 'gold',
    label: 'Ouro Noturno',
    minLevel: 6,
    gradientClass: 'bg-gradient-to-r from-[#18151D] via-[#92400E] to-[#F59E0B]',
    previewCss: 'linear-gradient(135deg, #18151D 0%, #92400E 55%, #F59E0B 100%)',
  },
  {
    id: 'obsidian',
    label: 'Obsidiana VIP',
    minLevel: 7,
    gradientClass: 'bg-gradient-to-r from-[#0F172A] via-[#4F46E5] to-[#EC4899]',
    previewCss: 'linear-gradient(135deg, #0F172A 0%, #4F46E5 55%, #EC4899 100%)',
  },
];

export interface AppSettings {
  themeMode: ThemeMode;
  accentColor: AccentColorId;
  profileBanner: ProfileBannerId;
  cardGlowEnabled: boolean;
  highCompatOnly: boolean;
  showVipStatus: boolean;
  soundEnabled: boolean;
  messageToastsEnabled: boolean;
  showDistance: boolean;
  showAge: boolean;
  discoveryPaused: boolean;
  preferOnline: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  themeMode: 'light',
  accentColor: 'crimson',
  profileBanner: 'none',
  cardGlowEnabled: true,
  highCompatOnly: false,
  showVipStatus: true,
  soundEnabled: true,
  messageToastsEnabled: true,
  showDistance: true,
  showAge: true,
  discoveryPaused: false,
  preferOnline: false,
};

const GLOBAL_APPEARANCE_KEY = 'kupido_global_appearance_v1';
const USER_SETTINGS_KEY = (userId: string) => `kupido_app_settings_${userId}`;

export function loadAppSettings(userId?: string | null): AppSettings {
  try {
    const rawUser = userId ? window.localStorage.getItem(USER_SETTINGS_KEY(userId)) : null;
    const rawGlobal = window.localStorage.getItem(GLOBAL_APPEARANCE_KEY);
    const parsedUser = rawUser ? (JSON.parse(rawUser) as Partial<AppSettings>) : {};
    const parsedGlobal = rawGlobal ? (JSON.parse(rawGlobal) as Partial<AppSettings>) : {};

    return {
      ...DEFAULT_APP_SETTINGS,
      ...parsedGlobal,
      ...parsedUser,
    };
  } catch {
    return { ...DEFAULT_APP_SETTINGS };
  }
}

export function saveAppSettings(settings: AppSettings, userId?: string | null): void {
  try {
    const appearancePayload = {
      themeMode: settings.themeMode,
      accentColor: settings.accentColor,
      profileBanner: settings.profileBanner,
    };
    window.localStorage.setItem(GLOBAL_APPEARANCE_KEY, JSON.stringify(appearancePayload));
    if (userId) {
      window.localStorage.setItem(USER_SETTINGS_KEY(userId), JSON.stringify(settings));
    }
  } catch {
    // ignore storage errors
  }
}

export function resolveIsDark(mode: ThemeMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

export function applyAppearanceToDocument(settings: Pick<AppSettings, 'themeMode' | 'accentColor'>): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isDark = resolveIsDark(settings.themeMode);

  if (isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  const preset =
    ACCENT_COLOR_PRESETS.find((c) => c.id === settings.accentColor) ||
    ACCENT_COLOR_PRESETS[0];

  root.style.setProperty('--color-kupido-pink', preset.hex);
  root.style.setProperty('--kupido-accent-hover', preset.hoverHex);
}
