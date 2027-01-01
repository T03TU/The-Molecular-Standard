export type ThemeId = 'obsidian' | 'slate' | 'espresso' | 'alabaster';

export interface ThemeOption {
  id: ThemeId;
  name: string;
  subtitle: string;
  mode: 'dark' | 'light';
  swatches: {
    bg: string;
    panel: string;
    accent: string;
    text: string;
  };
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
];

const STORAGE_KEY = 'molecular-theme-v1';

export function getStoredTheme(): ThemeId {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) as ThemeId | null;
    if (raw && THEME_OPTIONS.some((t) => t.id === raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return 'obsidian';
}

export function applyTheme(theme: ThemeId): void {
  const valid = THEME_OPTIONS.some((t) => t.id === theme) ? theme : 'obsidian';
  document.documentElement.setAttribute('data-theme', valid);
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
