export type BuiltInThemeId =
  | 'obsidian'
  | 'slate'
  | 'espresso'
  | 'forest'
  | 'alabaster'
  | 'blossom';

export type ThemeId = BuiltInThemeId | `custom:${string}`;

export interface ThemeSwatches {
  bg: string;
  panel: string;
  accent: string;
  text: string;
}

export interface ThemeOption {
  id: BuiltInThemeId;
  name: string;
  subtitle: string;
  mode: 'dark' | 'light';
  swatches: ThemeSwatches;
}

export interface CustomThemeDefinition {
  id: `custom:${string}`;
  name: string;
  mode: 'dark' | 'light';
  swatches: ThemeSwatches;
  createdAt: number;
}

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'obsidian',
    name: 'Obsidian Gold',
    subtitle: 'Signature deep obsidian with brushed gold ink.',
    mode: 'dark',
    swatches: { bg: '#0f0f0d', panel: '#171613', accent: '#e8bd65', text: '#f4f0e7' },
  },
  {
    id: 'forest',
    name: 'Emerald Forest',
    subtitle: 'Deep botanical green surfaces with crisp mint-gold highlights.',
    mode: 'dark',
    swatches: { bg: '#0b1410', panel: '#12201a', accent: '#5fd496', text: '#eaf4ee' },
  },
  {
    id: 'slate',
    name: 'Midnight Slate',
    subtitle: 'Cool charcoal surfaces with silver-blue and champagne highlights.',
    mode: 'dark',
    swatches: { bg: '#0d1117', panel: '#151b24', accent: '#8ab4e8', text: '#eef2f7' },
  },
  {
    id: 'espresso',
    name: 'Espresso Bronze',
    subtitle: 'Warm dark walnut paired with burnished copper and brass.',
    mode: 'dark',
    swatches: { bg: '#130e0b', panel: '#1d1612', accent: '#df9c62', text: '#f6eee6' },
  },
  {
    id: 'alabaster',
    name: 'Alabaster Ledger',
    subtitle: 'Crisp warm parchment light mode with deep bronze typography.',
    mode: 'light',
    swatches: { bg: '#f6f2ea', panel: '#fffcf6', accent: '#8c6118', text: '#1f1b15' },
  },
  {
    id: 'blossom',
    name: 'Rose Blossom',
    subtitle: 'Bright petal-pink light surfaces with rich berry-rose accents.',
    mode: 'light',
    swatches: { bg: '#fdf2f6', panel: '#ffffff', accent: '#c93c74', text: '#2e1621' },
  },
];

const STORAGE_KEY = 'molecular-theme-v1';
const CUSTOM_STORAGE_KEY = 'molecular-custom-themes-v1';
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const CUSTOM_VAR_NAMES = [
  '--color-obsidian',
  '--color-panel',
  '--color-panel-elevated',
  '--color-panel-hover',
  '--color-gold',
  '--color-gold-bright',
  '--color-gold-dim',
  '--color-ivory',
  '--color-stone',
  '--color-stone-dim',
  '--color-sage',
  '--color-terracotta',
  '--color-line',
  '--color-line-strong',
  '--glow-color',
  '--scroll-track',
  '--scroll-thumb',
  '--scroll-thumb-hover',
] as const;

function sanitizeHex(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value.trim()) ? value.trim() : fallback;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g).toString(16).padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`;
}

function mixHex(a: string, b: string, weightB: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const w = Math.max(0, Math.min(1, weightB));
  return rgbToHex(ar + (br - ar) * w, ag + (bg - ag) * w, ab + (bb - ab) * w);
}

function rgbaFromHex(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function inferThemeMode(bgHex: string): 'dark' | 'light' {
  return getRelativeLuminance(sanitizeHex(bgHex, '#0f0f0d')) > 0.45 ? 'light' : 'dark';
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const la = getRelativeLuminance(sanitizeHex(hexA, '#0f0f0d'));
  const lb = getRelativeLuminance(sanitizeHex(hexB, '#ffffff'));
  const bright = Math.max(la, lb);
  const dark = Math.min(la, lb);
  return (bright + 0.05) / (dark + 0.05);
}

export function deriveCustomCssVars(def: CustomThemeDefinition): Record<string, string> {
  const bg = sanitizeHex(def.swatches.bg, '#0f0f0d');
  const panel = sanitizeHex(def.swatches.panel, '#171613');
  const accent = sanitizeHex(def.swatches.accent, '#e8bd65');
  const text = sanitizeHex(def.swatches.text, '#f4f0e7');
  const isLight = def.mode === 'light';

  const panelElevated = isLight ? mixHex(panel, bg, 0.55) : mixHex(panel, '#ffffff', 0.05);
  const panelHover = isLight ? mixHex(panel, bg, 0.85) : mixHex(panel, '#ffffff', 0.1);
  const goldBright = isLight ? mixHex(accent, text, 0.42) : mixHex(accent, '#ffffff', 0.45);
  const goldDim = isLight ? mixHex(accent, text, 0.22) : mixHex(accent, bg, 0.35);
  const stone = mixHex(text, bg, isLight ? 0.32 : 0.34);
  const stoneDim = mixHex(text, bg, isLight ? 0.48 : 0.52);

  return {
    '--color-obsidian': bg,
    '--color-panel': panel,
    '--color-panel-elevated': panelElevated,
    '--color-panel-hover': panelHover,
    '--color-gold': accent,
    '--color-gold-bright': goldBright,
    '--color-gold-dim': goldDim,
    '--color-ivory': text,
    '--color-stone': stone,
    '--color-stone-dim': stoneDim,
    '--color-sage': isLight ? '#236e42' : '#7fd0a5',
    '--color-terracotta': isLight ? '#b03542' : '#ea938c',
    '--color-line': rgbaFromHex(isLight ? goldBright : accent, isLight ? 0.18 : 0.2),
    '--color-line-strong': rgbaFromHex(isLight ? goldBright : accent, isLight ? 0.36 : 0.38),
    '--glow-color': rgbaFromHex(accent, isLight ? 0.12 : 0.16),
    '--scroll-track': mixHex(bg, panel, 0.5),
    '--scroll-thumb': mixHex(bg, text, isLight ? 0.22 : 0.24),
    '--scroll-thumb-hover': mixHex(bg, text, isLight ? 0.34 : 0.36),
  };
}

export function getCustomThemes(): CustomThemeDefinition[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is CustomThemeDefinition => {
        return (
          item &&
          typeof item.id === 'string' &&
          item.id.startsWith('custom:') &&
          typeof item.name === 'string' &&
          item.name.trim().length > 0 &&
          item.swatches &&
          typeof item.swatches === 'object'
        );
      })
      .slice(0, 12)
      .map((item) => {
        const bg = sanitizeHex(item.swatches.bg, '#0f0f0d');
        const mode = item.mode === 'light' || item.mode === 'dark' ? item.mode : inferThemeMode(bg);
        return {
          id: item.id,
          name: item.name.trim().slice(0, 32),
          mode,
          swatches: {
            bg,
            panel: sanitizeHex(item.swatches.panel, mode === 'light' ? '#ffffff' : '#171613'),
            accent: sanitizeHex(item.swatches.accent, '#5fd496'),
            text: sanitizeHex(item.swatches.text, mode === 'light' ? '#1e1b18' : '#f4f0e7'),
          },
          createdAt: Number(item.createdAt) || Date.now(),
        };
      });
  } catch {
    return [];
  }
}

export function saveCustomTheme(input: {
  id?: `custom:${string}`;
  name: string;
  mode?: 'dark' | 'light';
  swatches: ThemeSwatches;
}): CustomThemeDefinition {
  const existing = getCustomThemes();
  const bg = sanitizeHex(input.swatches.bg, '#0f0f0d');
  const mode = input.mode ?? inferThemeMode(bg);
  const cleanName = input.name.trim().slice(0, 32) || 'Custom Theme';
  const id: `custom:${string}` =
    input.id && input.id.startsWith('custom:')
      ? input.id
      : `custom:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const nextDef: CustomThemeDefinition = {
    id,
    name: cleanName,
    mode,
    swatches: {
      bg,
      panel: sanitizeHex(input.swatches.panel, mode === 'light' ? '#ffffff' : '#171613'),
      accent: sanitizeHex(input.swatches.accent, mode === 'light' ? '#c93c74' : '#5fd496'),
      text: sanitizeHex(input.swatches.text, mode === 'light' ? '#1e1b18' : '#f4f0e7'),
    },
    createdAt: Date.now(),
  };

  const withoutOld = existing.filter((t) => t.id !== id);
  const updated = [nextDef, ...withoutOld].slice(0, 12);
  try {
    window.localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }
  return nextDef;
}

export function deleteCustomTheme(id: `custom:${string}`): CustomThemeDefinition[] {
  const updated = getCustomThemes().filter((t) => t.id !== id);
  try {
    window.localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }
  if (getStoredTheme() === id) {
    applyTheme('obsidian');
  }
  return updated;
}

function clearCustomVars(): void {
  const root = document.documentElement;
  CUSTOM_VAR_NAMES.forEach((name) => root.style.removeProperty(name));
  root.style.removeProperty('color-scheme');
}

export function getAllThemeIds(customThemes?: CustomThemeDefinition[]): ThemeId[] {
  const custom = customThemes ?? getCustomThemes();
  return [...THEME_OPTIONS.map((t) => t.id), ...custom.map((c) => c.id)];
}

export function getStoredTheme(): ThemeId {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) as ThemeId | null;
    if (!raw) return 'obsidian';
    if (THEME_OPTIONS.some((t) => t.id === raw)) return raw;
    if (raw.startsWith('custom:') && getCustomThemes().some((c) => c.id === raw)) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'obsidian';
}

export function applyTheme(theme: ThemeId, customThemes?: CustomThemeDefinition[]): void {
  const root = document.documentElement;
  const customList = customThemes ?? getCustomThemes();
  const customMatch = theme.startsWith('custom:')
    ? customList.find((c) => c.id === theme)
    : undefined;

  if (customMatch) {
    const vars = deriveCustomCssVars(customMatch);
    root.setAttribute('data-theme', 'custom');
    Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
    root.style.setProperty('color-scheme', customMatch.mode);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', customMatch.swatches.bg);
    try {
      window.localStorage.setItem(STORAGE_KEY, customMatch.id);
    } catch {
      // ignore storage errors
    }
    return;
  }

  clearCustomVars();
  const valid = THEME_OPTIONS.some((t) => t.id === theme) ? theme : 'obsidian';
  root.setAttribute('data-theme', valid);
  const opt = THEME_OPTIONS.find((t) => t.id === valid);
  if (opt) {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', opt.swatches.bg);
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, valid);
  } catch {
    // ignore storage errors
  }
}

export function previewThemeVars(def: CustomThemeDefinition | null, fallbackTheme: ThemeId): void {
  if (!def) {
    applyTheme(fallbackTheme);
    return;
  }
  const root = document.documentElement;
  const vars = deriveCustomCssVars(def);
  root.setAttribute('data-theme', 'custom');
  Object.entries(vars).forEach(([k, v]) => root.style.setProperty(k, v));
  root.style.setProperty('color-scheme', def.mode);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', def.swatches.bg);
}
