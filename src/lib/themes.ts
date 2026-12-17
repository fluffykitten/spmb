export type ThemeId = 'default' | 'minimalist' | 'heritage';

export interface AccentPreset {
  label: string;
  hex: string;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  tagline: string;
  description: string;
  supportsAccentPicker: boolean;
  defaultAccent: string;
  accentPresets: AccentPreset[];
  previewBg: string;
  previewSurface: string;
  previewBorder: string;
}

export const DEFAULT_THEME: ThemeId = 'default';
export const DEFAULT_ACCENT_COLOR = '#0F766E';

export const ACCENT_PRESETS: AccentPreset[] = [
  { label: 'Hijau Teal (Default)', hex: '#0F766E' },
  { label: 'Hitam Monokrom', hex: '#111111' },
  { label: 'Biru Cobalt', hex: '#2563EB' },
];

export const HERITAGE_ACCENT_PRESETS: AccentPreset[] = [
  { label: 'Oxford Navy (Default)', hex: '#1B365D' },
  { label: 'Marun Akademik', hex: '#6B1D2F' },
  { label: 'Forest Green', hex: '#1E4D3B' },
];

export const THEME_REGISTRY: ThemeDefinition[] = [
  {
    id: 'default',
    name: 'Classic Portal',
    tagline: 'Standar Bawaan',
    description:
      'Tampilan portal klasik dengan sidebar navigasi penuh, slideshow foto hero di halaman depan, dan aksen warna biru-emerald.',
    supportsAccentPicker: false,
    defaultAccent: '#2563EB',
    accentPresets: [],
    previewBg: '#F8FAFC',
    previewSurface: '#FFFFFF',
    previewBorder: '#E2E8F0',
  },
  {
    id: 'minimalist',
    name: 'Soft Minimalism',
    tagline: 'Bersih, Modern & Jelas',
    description:
      'Kanvas abu-abu lembut (#F7F8FA), kartu putih ber-elevasi halus, navigasi sidebar bersih, badge status semantik lembut, dan formulir multi-step terarah.',
    supportsAccentPicker: true,
    defaultAccent: DEFAULT_ACCENT_COLOR,
    accentPresets: ACCENT_PRESETS,
    previewBg: '#F7F8FA',
    previewSurface: '#FFFFFF',
    previewBorder: '#E2E8F0',
  },
  {
    id: 'heritage',
    name: 'Academic Heritage',
    tagline: 'Formal & Prestisius',
    description:
      'Nuansa kertas gading hangat (#FAF8F5), judul editorial serif Newsreader, border parchment (#E7E2D8), dan aksen emas halus (#B08D57).',
    supportsAccentPicker: true,
    defaultAccent: '#1B365D',
    accentPresets: HERITAGE_ACCENT_PRESETS,
    previewBg: '#FAF8F5',
    previewSurface: '#FFFFFF',
    previewBorder: '#E7E2D8',
  },
];

export function isValidThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && THEME_REGISTRY.some((item) => item.id === value);
}

export function isValidHexColor(hex: string): boolean {
  return /^#([0-9A-Fa-f]{6})$/.test(hex.trim());
}

export function normalizeHexColor(hex: unknown, fallback = DEFAULT_ACCENT_COLOR): string {
  if (typeof hex !== 'string') return fallback;
  const trimmed = hex.trim().toUpperCase();
  return isValidHexColor(trimmed) ? trimmed : fallback;
}

export function getContrastTextColor(hex: string): '#FFFFFF' | '#111111' {
  const clean = normalizeHexColor(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  // Relative luminance YIQ formula
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 165 ? '#111111' : '#FFFFFF';
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = normalizeHexColor(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
