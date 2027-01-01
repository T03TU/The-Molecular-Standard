export type FontRole = 'display' | 'body' | 'mono';

export type FontCategory =
  | 'serif'
  | 'sans'
  | 'display'
  | 'accessible'
  | 'mono'
  | 'system';

export interface FontOption {
  id: string;
  name: string;
  category: FontCategory;
  note: string;
  stack: string;
  /** Google Fonts css2 family spec (omit for preloaded defaults or system stacks) */
  googleFamily?: string;
  /** Already loaded via index.html */
  preloaded?: boolean;
  sample: string;
}

export interface FontPreference {
  display: string;
  body: string;
  mono: string;
}

export interface FontPairingPreset {
  id: string;
  name: string;
  subtitle: string;
  pref: FontPreference;
}

export const DISPLAY_FONTS: FontOption[] = [
  {
    id: 'cormorant-garamond',
    name: 'Cormorant Garamond',
    category: 'serif',
    note: 'Signature editorial serif with refined contrast.',
    stack: '"Cormorant Garamond", Georgia, "Times New Roman", serif',
    googleFamily: 'Cormorant+Garamond:wght@400;500;600;700',
    preloaded: true,
    sample: 'Household Treasury',
  },
  {
    id: 'playfair-display',
    name: 'Playfair Display',
    category: 'serif',
    note: 'High-contrast classic serif with poised elegance.',
    stack: '"Playfair Display", Georgia, serif',
    googleFamily: 'Playfair+Display:wght@400;500;600;700',
    sample: 'Household Treasury',
  },
  {
    id: 'libre-baskerville',
    name: 'Libre Baskerville',
    category: 'serif',
    note: 'Sturdy bookish serif crafted for screen clarity.',
    stack: '"Libre Baskerville", Georgia, serif',
    googleFamily: 'Libre+Baskerville:wght@400;700',
    sample: 'Household Treasury',
  },
  {
    id: 'lora',
    name: 'Lora',
    category: 'serif',
    note: 'Warm contemporary serif with gentle calligraphic curves.',
    stack: '"Lora", Georgia, serif',
    googleFamily: 'Lora:wght@400;500;600;700',
    sample: 'Household Treasury',
  },
  {
    id: 'merriweather',
    name: 'Merriweather',
    category: 'serif',
    note: 'Balanced, bold-hearted serif tuned for comfortable reading.',
    stack: '"Merriweather", Georgia, serif',
    googleFamily: 'Merriweather:wght@400;700',
    sample: 'Household Treasury',
  },
  {
    id: 'dm-serif-display',
    name: 'DM Serif Display',
    category: 'display',
    note: 'Crisp high-contrast headlines with modern restraint.',
    stack: '"DM Serif Display", Georgia, serif',
    googleFamily: 'DM+Serif+Display:wght@400',
    sample: 'Household Treasury',
  },
  {
    id: 'fraunces',
    name: 'Fraunces',
    category: 'display',
    note: 'Expressive soft serif with rich character at large sizes.',
    stack: '"Fraunces", Georgia, serif',
    googleFamily: 'Fraunces:wght@400;500;600;700',
    sample: 'Household Treasury',
  },
  {
    id: 'crimson-pro',
    name: 'Crimson Pro',
    category: 'serif',
    note: 'Graceful old-style serif reminiscent of classic ledgers.',
    stack: '"Crimson Pro", Georgia, serif',
    googleFamily: 'Crimson+Pro:wght@400;500;600;700',
    sample: 'Household Treasury',
  },
  {
    id: 'inter',
    name: 'Inter',
    category: 'sans',
    note: 'Neutral precision sans-serif for crisp modern dashboards.',
    stack: '"Inter", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'Inter:wght@400;500;600;700',
    sample: 'Household Treasury',
  },
  {
    id: 'plus-jakarta-sans',
    name: 'Plus Jakarta Sans',
    category: 'sans',
    note: 'Friendly geometric sans matching the app’s body style.',
    stack: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'Plus+Jakarta+Sans:wght@400;500;600;700',
    preloaded: true,
    sample: 'Household Treasury',
  },
  {
    id: 'outfit',
    name: 'Outfit',
    category: 'sans',
    note: 'Clean rounded geometry with effortless balance.',
    stack: '"Outfit", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'Outfit:wght@400;500;600;700',
    sample: 'Household Treasury',
  },
  {
    id: 'space-grotesk',
    name: 'Space Grotesk',
    category: 'display',
    note: 'Distinctive neo-grotesk with crisp technical flair.',
    stack: '"Space Grotesk", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'Space+Grotesk:wght@400;500;600;700',
    sample: 'Household Treasury',
  },
  {
    id: 'manrope',
    name: 'Manrope',
    category: 'sans',
    note: 'Open, refined sans-serif with clean figure proportions.',
    stack: '"Manrope", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'Manrope:wght@400;500;600;700',
    sample: 'Household Treasury',
  },
  {
    id: 'sora',
    name: 'Sora',
    category: 'display',
    note: 'Contemporary fintech aesthetic with generous width.',
    stack: '"Sora", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'Sora:wght@400;500;600;700',
    sample: 'Household Treasury',
  },
  {
    id: 'georgia',
    name: 'Georgia',
    category: 'system',
    note: 'Classic built-in serif with zero network download.',
    stack: 'Georgia, "Times New Roman", serif',
    sample: 'Household Treasury',
  },
  {
    id: 'system-ui',
    name: 'System UI',
    category: 'system',
    note: 'Native device font for instant rendering and familiarity.',
    stack: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    sample: 'Household Treasury',
  },
];

export const BODY_FONTS: FontOption[] = [
  {
    id: 'plus-jakarta-sans',
    name: 'Plus Jakarta Sans',
    category: 'sans',
    note: 'Default balanced sans-serif for clarity and warmth.',
    stack: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    googleFamily: 'Plus+Jakarta+Sans:wght@400;500;600;700',
    preloaded: true,
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'inter',
    name: 'Inter',
    category: 'sans',
    note: 'Ultra-legible interface typeface designed for screens.',
    stack: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    googleFamily: 'Inter:wght@400;500;600;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'dm-sans',
    name: 'DM Sans',
    category: 'sans',
    note: 'Low-contrast geometric sans with calm readability.',
    stack: '"DM Sans", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'DM+Sans:wght@400;500;600;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'manrope',
    name: 'Manrope',
    category: 'sans',
    note: 'Modern humanist-geometric blend ideal for finance.',
    stack: '"Manrope", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'Manrope:wght@400;500;600;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'work-sans',
    name: 'Work Sans',
    category: 'sans',
    note: 'Crisp grotesk tuned for medium and small text sizes.',
    stack: '"Work Sans", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'Work+Sans:wght@400;500;600;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'nunito-sans',
    name: 'Nunito Sans',
    category: 'sans',
    note: 'Softly proportioned sans-serif with approachable tone.',
    stack: '"Nunito Sans", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'Nunito+Sans:wght@400;500;600;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'rubik',
    name: 'Rubik',
    category: 'sans',
    note: 'Slightly rounded corners for a friendly modern feel.',
    stack: '"Rubik", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'Rubik:wght@400;500;600;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'outfit',
    name: 'Outfit',
    category: 'sans',
    note: 'Geometric clarity with clean open letterforms.',
    stack: '"Outfit", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'Outfit:wght@400;500;600;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'source-sans-3',
    name: 'Source Sans 3',
    category: 'sans',
    note: 'Generous spacing built for effortless long reading.',
    stack: '"Source Sans 3", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'Source+Sans+3:wght@400;500;600;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'ibm-plex-sans',
    name: 'IBM Plex Sans',
    category: 'sans',
    note: 'Structured corporate-editorial precision and clarity.',
    stack: '"IBM Plex Sans", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'IBM+Plex+Sans:wght@400;500;600;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'poppins',
    name: 'Poppins',
    category: 'sans',
    note: 'Rounded geometric shapes with crisp contemporary charm.',
    stack: '"Poppins", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'Poppins:wght@400;500;600;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'lato',
    name: 'Lato',
    category: 'sans',
    note: 'Warm, stable, and universally pleasant for everyday use.',
    stack: '"Lato", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'Lato:wght@400;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'open-sans',
    name: 'Open Sans',
    category: 'sans',
    note: 'Clear neutral letterforms optimized across all screens.',
    stack: '"Open Sans", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'Open+Sans:wght@400;500;600;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'roboto',
    name: 'Roboto',
    category: 'sans',
    note: 'Clean mechanical skeleton with friendly open curves.',
    stack: '"Roboto", -apple-system, BlinkMacSystemFont, sans-serif',
    googleFamily: 'Roboto:wght@400;500;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'atkinson-hyperlegible',
    name: 'Atkinson Hyperlegible',
    category: 'accessible',
    note: 'Designed for maximum character distinction and low-vision ease.',
    stack: '"Atkinson Hyperlegible", -apple-system, sans-serif',
    googleFamily: 'Atkinson+Hyperlegible:wght@400;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'lexend',
    name: 'Lexend',
    category: 'accessible',
    note: 'Tuned for reduced visual crowding and smoother reading speed.',
    stack: '"Lexend", -apple-system, sans-serif',
    googleFamily: 'Lexend:wght@400;500;600;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'lora',
    name: 'Lora',
    category: 'serif',
    note: 'Editorial serif body text for a calm journal feel.',
    stack: '"Lora", Georgia, serif',
    googleFamily: 'Lora:wght@400;500;600;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'merriweather',
    name: 'Merriweather',
    category: 'serif',
    note: 'Substantial serif designed specifically for screens.',
    stack: '"Merriweather", Georgia, serif',
    googleFamily: 'Merriweather:wght@400;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'source-serif-4',
    name: 'Source Serif 4',
    category: 'serif',
    note: 'Refined literary serif balancing crispness and warmth.',
    stack: '"Source Serif 4", Georgia, serif',
    googleFamily: 'Source+Serif+4:wght@400;500;600;700',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
  {
    id: 'system-ui',
    name: 'System UI',
    category: 'system',
    note: 'Your operating system’s native interface typeface.',
    stack: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    sample: 'Balance updates sync instantly across your household ledger.',
  },
];

export const MONO_FONTS: FontOption[] = [
  {
    id: 'jetbrains-mono',
    name: 'JetBrains Mono',
    category: 'mono',
    note: 'Default crisp monospace with sharp tabular digits.',
    stack: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    googleFamily: 'JetBrains+Mono:wght@400;500;600',
    preloaded: true,
    sample: 'ℏ 1,240.50 QRK · $496.20 NZD',
  },
  {
    id: 'ibm-plex-mono',
    name: 'IBM Plex Mono',
    category: 'mono',
    note: 'Balanced technical mono with distinguished numerals.',
    stack: '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    googleFamily: 'IBM+Plex+Mono:wght@400;500;600',
    sample: 'ℏ 1,240.50 QRK · $496.20 NZD',
  },
  {
    id: 'fira-code',
    name: 'Fira Code',
    category: 'mono',
    note: 'Clean proportions designed for rapid numeric scanning.',
    stack: '"Fira Code", ui-monospace, SFMono-Regular, Menlo, monospace',
    googleFamily: 'Fira+Code:wght@400;500;600',
    sample: 'ℏ 1,240.50 QRK · $496.20 NZD',
  },
  {
    id: 'source-code-pro',
    name: 'Source Code Pro',
    category: 'mono',
    note: 'Open, evenly spaced figures that stay easy on the eyes.',
    stack: '"Source Code Pro", ui-monospace, SFMono-Regular, Menlo, monospace',
    googleFamily: 'Source+Code+Pro:wght@400;500;600',
    sample: 'ℏ 1,240.50 QRK · $496.20 NZD',
  },
  {
    id: 'space-mono',
    name: 'Space Mono',
    category: 'mono',
    note: 'Editorial geometric mono with retro ledger character.',
    stack: '"Space Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    googleFamily: 'Space+Mono:wght@400;700',
    sample: 'ℏ 1,240.50 QRK · $496.20 NZD',
  },
  {
    id: 'roboto-mono',
    name: 'Roboto Mono',
    category: 'mono',
    note: 'Familiar, compact monospace tuned for crisp tables.',
    stack: '"Roboto Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    googleFamily: 'Roboto+Mono:wght@400;500;600',
    sample: 'ℏ 1,240.50 QRK · $496.20 NZD',
  },
  {
    id: 'inconsolata',
    name: 'Inconsolata',
    category: 'mono',
    note: 'Refined humanist monospace with warm narrow digits.',
    stack: '"Inconsolata", ui-monospace, SFMono-Regular, Menlo, monospace',
    googleFamily: 'Inconsolata:wght@400;500;600;700',
    sample: 'ℏ 1,240.50 QRK · $496.20 NZD',
  },
  {
    id: 'system-mono',
    name: 'System Mono',
    category: 'system',
    note: 'Built-in device monospace with instant zero-download load.',
    stack: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    sample: 'ℏ 1,240.50 QRK · $496.20 NZD',
  },
];

export const DEFAULT_FONT_PREFERENCE: FontPreference = {
  display: 'cormorant-garamond',
  body: 'plus-jakarta-sans',
  mono: 'jetbrains-mono',
};

export const FONT_PAIRINGS: FontPairingPreset[] = [
  {
    id: 'molecular-classic',
    name: 'Molecular Classic',
    subtitle: 'Signature Cormorant Garamond, Plus Jakarta Sans & JetBrains Mono.',
    pref: {
      display: 'cormorant-garamond',
      body: 'plus-jakarta-sans',
      mono: 'jetbrains-mono',
    },
  },
  {
    id: 'editorial-ledger',
    name: 'Editorial Ledger',
    subtitle: 'Playfair Display headlines with Source Sans 3 & IBM Plex Mono.',
    pref: {
      display: 'playfair-display',
      body: 'source-sans-3',
      mono: 'ibm-plex-mono',
    },
  },
  {
    id: 'modern-fintech',
    name: 'Modern Fintech',
    subtitle: 'Clean Inter throughout with sharp Roboto Mono numbers.',
    pref: {
      display: 'inter',
      body: 'inter',
      mono: 'roboto-mono',
    },
  },
  {
    id: 'warm-literary',
    name: 'Warm Literary',
    subtitle: 'Fraunces display paired with Lora body & Inconsolata figures.',
    pref: {
      display: 'fraunces',
      body: 'lora',
      mono: 'inconsolata',
    },
  },
  {
    id: 'clean-geometric',
    name: 'Clean Geometric',
    subtitle: 'Outfit headings, DM Sans interface & Fira Code numerals.',
    pref: {
      display: 'outfit',
      body: 'dm-sans',
      mono: 'fira-code',
    },
  },
  {
    id: 'precision-terminal',
    name: 'Precision Terminal',
    subtitle: 'Space Grotesk titles with IBM Plex Sans & Space Mono.',
    pref: {
      display: 'space-grotesk',
      body: 'ibm-plex-sans',
      mono: 'space-mono',
    },
  },
  {
    id: 'high-legibility',
    name: 'High Legibility',
    subtitle: 'Libre Baskerville headers, Atkinson Hyperlegible & Source Code Pro.',
    pref: {
      display: 'libre-baskerville',
      body: 'atkinson-hyperlegible',
      mono: 'source-code-pro',
    },
  },
  {
    id: 'system-native',
    name: 'System Native',
    subtitle: 'Zero external font downloads using your device’s native typefaces.',
    pref: {
      display: 'system-ui',
      body: 'system-ui',
      mono: 'system-mono',
    },
  },
];

const GLOBAL_STORAGE_KEY = 'molecular-font-v1';
const ACTIVE_LINK_ID = 'molecular-active-fonts';
const CATALOG_LINK_ID = 'molecular-font-catalog';

function storageKeyForUser(uid?: string): string {
  return uid ? `${GLOBAL_STORAGE_KEY}:${uid}` : GLOBAL_STORAGE_KEY;
}

export function findFontOption(role: FontRole, id: string): FontOption {
  const pool = role === 'display' ? DISPLAY_FONTS : role === 'body' ? BODY_FONTS : MONO_FONTS;
  return pool.find((f) => f.id === id) ?? pool[0];
}

export function normalizeFontPreference(raw?: Partial<FontPreference> | null): FontPreference {
  return {
    display: findFontOption('display', raw?.display ?? DEFAULT_FONT_PREFERENCE.display).id,
    body: findFontOption('body', raw?.body ?? DEFAULT_FONT_PREFERENCE.body).id,
    mono: findFontOption('mono', raw?.mono ?? DEFAULT_FONT_PREFERENCE.mono).id,
  };
}

export function getStoredFontPreference(uid?: string): FontPreference {
  try {
    const raw = uid
      ? window.localStorage.getItem(storageKeyForUser(uid))
      : window.localStorage.getItem(GLOBAL_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_FONT_PREFERENCE };
    const parsed = JSON.parse(raw) as Partial<FontPreference>;
    return normalizeFontPreference(parsed);
  } catch {
    return { ...DEFAULT_FONT_PREFERENCE };
  }
}

function buildGoogleFontsUrl(families: string[]): string | null {
  const unique = Array.from(new Set(families.filter(Boolean)));
  if (unique.length === 0) return null;
  const query = unique.map((f) => `family=${f}`).join('&');
  return `https://fonts.googleapis.com/css2?${query}&display=swap`;
}

function ensureStylesheet(id: string, href: string | null): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(id) as HTMLLinkElement | null;
  if (!href) {
    if (existing) existing.remove();
    return;
  }
  if (existing) {
    if (existing.href !== href) existing.href = href;
    return;
  }
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

/** Lazily load all selectable font families so every card previews in its authentic typeface. */
export function loadFontCatalogStylesheet(): void {
  const allFamilies = [...DISPLAY_FONTS, ...BODY_FONTS, ...MONO_FONTS]
    .filter((f) => !f.preloaded && f.googleFamily)
    .map((f) => f.googleFamily!);
  ensureStylesheet(CATALOG_LINK_ID, buildGoogleFontsUrl(allFamilies));
}

export function applyFontPreference(pref: FontPreference, uid?: string): FontPreference {
  const clean = normalizeFontPreference(pref);
  const display = findFontOption('display', clean.display);
  const body = findFontOption('body', clean.body);
  const mono = findFontOption('mono', clean.mono);

  // Load any non-preloaded selected Google Fonts
  const needed = [display, body, mono]
    .filter((f) => !f.preloaded && f.googleFamily)
    .map((f) => f.googleFamily!);
  ensureStylesheet(ACTIVE_LINK_ID, buildGoogleFontsUrl(needed));

  const root = document.documentElement;
  root.style.setProperty('--font-serif', display.stack);
  root.style.setProperty('--font-sans', body.stack);
  root.style.setProperty('--font-mono', mono.stack);

  try {
    const serialized = JSON.stringify(clean);
    window.localStorage.setItem(GLOBAL_STORAGE_KEY, serialized);
    if (uid) {
      window.localStorage.setItem(storageKeyForUser(uid), serialized);
    }
  } catch {
    // ignore storage errors
  }

  return clean;
}
