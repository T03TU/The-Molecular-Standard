import { useEffect, useMemo, useState } from 'react';
import { Check, RotateCcw, Search, Type } from 'lucide-react';
import {
  BODY_FONTS,
  DEFAULT_FONT_PREFERENCE,
  DISPLAY_FONTS,
  FONT_PAIRINGS,
  MONO_FONTS,
  findFontOption,
  loadFontCatalogStylesheet,
  type FontCategory,
  type FontOption,
  type FontPreference,
  type FontRole,
} from '../lib/fonts';

interface FontStudioProps {
  fontPref: FontPreference;
  onFontChange: (next: FontPreference) => void;
  notify: (msg: string, tone?: 'gold' | 'error' | 'sage') => void;
}

const ROLE_TABS: ReadonlyArray<{ id: FontRole; label: string; description: string }> = [
  { id: 'display', label: 'Headings & Display', description: 'Page titles, section headings, and KPI figures.' },
  { id: 'body', label: 'Body & Interface', description: 'Paragraphs, navigation, forms, and labels.' },
  { id: 'mono', label: 'Numbers & Codes', description: 'Ledger figures, currency amounts, dates, and invite codes.' },
];

const CATEGORY_LABELS: Record<'all' | FontCategory, string> = {
  all: 'All',
  serif: 'Serif',
  sans: 'Sans-serif',
  display: 'Display',
  accessible: 'Accessible',
  mono: 'Monospace',
  system: 'System',
};

export function FontStudio({ fontPref, onFontChange, notify }: FontStudioProps) {
  const [roleTab, setRoleTab] = useState<FontRole>('display');
  const [category, setCategory] = useState<'all' | FontCategory>('all');
  const [search, setSearch] = useState('');

  // Load all preview font faces only when the user opens the font customizer
  useEffect(() => {
    loadFontCatalogStylesheet();
  }, []);

  const displayOpt = findFontOption('display', fontPref.display);
  const bodyOpt = findFontOption('body', fontPref.body);
  const monoOpt = findFontOption('mono', fontPref.mono);

  const pool: FontOption[] =
    roleTab === 'display' ? DISPLAY_FONTS : roleTab === 'body' ? BODY_FONTS : MONO_FONTS;

  const availableCategories = useMemo(() => {
    const cats = new Set<FontCategory>();
    pool.forEach((f) => cats.add(f.category));
    return ['all', ...Array.from(cats)] as Array<'all' | FontCategory>;
  }, [pool]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pool.filter((f) => {
      if (category !== 'all' && f.category !== category) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.note.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
      );
    });
  }, [pool, category, search]);

  const isDefault =
    fontPref.display === DEFAULT_FONT_PREFERENCE.display &&
    fontPref.body === DEFAULT_FONT_PREFERENCE.body &&
    fontPref.mono === DEFAULT_FONT_PREFERENCE.mono;

  function selectPairing(pairingId: string) {
    const preset = FONT_PAIRINGS.find((p) => p.id === pairingId);
    if (!preset) return;
    onFontChange({ ...preset.pref });
    notify(`Applied "${preset.name}" font pairing.`, 'gold');
  }

  function selectFont(role: FontRole, option: FontOption) {
    onFontChange({ ...fontPref, [role]: option.id });
    notify(`Updated ${role === 'display' ? 'heading' : role === 'body' ? 'body' : 'numeric'} font to ${option.name}.`, 'gold');
  }

  function handleReset() {
    onFontChange({ ...DEFAULT_FONT_PREFERENCE });
    notify('Fonts restored to Molecular Classic defaults.', 'sage');
  }

  return (
    <div className="space-y-8 pt-6 border-t border-line">
      {/* Header + Live Preview */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Type className="w-4 h-4 text-gold shrink-0" />
              <h2 className="font-serif text-2xl text-gold-bright">Font style</h2>
            </div>
            <p className="text-sm text-stone mt-1">
              Choose a curated pairing or mix headings, interface text, and tabular numbers independently. Saved personally for your account on this device.
            </p>
          </div>
          {!isDefault && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border border-line-strong text-stone hover:text-gold-bright rounded-lg hover:bg-panel-elevated cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset defaults
            </button>
          )}
        </div>

        {/* Live Typography Preview */}
        <div className="border border-line-strong bg-panel rounded-xl p-5 sm:p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-dim">
            <span className="uppercase tracking-[0.16em] text-gold">Live typography preview</span>
            <span className="font-mono">
              {displayOpt.name} · {bodyOpt.name} · {monoOpt.name}
            </span>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pt-1">
            <p className="font-serif text-3xl sm:text-4xl text-gold-bright leading-tight">
              The Molecular Standard
            </p>
            <span className="font-mono text-sm text-gold tabular-nums whitespace-nowrap">
              ℏ 2,480.00 QRK · $992.00 NZD
            </span>
          </div>
          <p className="text-sm text-stone leading-relaxed max-w-2xl">
            Every habit claim, shared goal, approval alert, and pay cycle deposit adopts your chosen typefaces immediately across the entire workspace.
          </p>
        </div>
      </section>

      {/* Curated Pairings */}
      <section className="space-y-3">
        <div>
          <h3 className="font-serif text-xl text-gold-bright">Curated font pairings</h3>
          <p className="text-xs text-stone-dim mt-0.5">
            Balanced combinations spanning classic serif, modern sans, high-legibility, and native system fonts.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {FONT_PAIRINGS.map((pairing) => {
            const active =
              fontPref.display === pairing.pref.display &&
              fontPref.body === pairing.pref.body &&
              fontPref.mono === pairing.pref.mono;
            const dOpt = findFontOption('display', pairing.pref.display);
            const bOpt = findFontOption('body', pairing.pref.body);
            const mOpt = findFontOption('mono', pairing.pref.mono);
            return (
              <button
                key={pairing.id}
                type="button"
                onClick={() => selectPairing(pairing.id)}
                className={`text-left border rounded-xl p-4 space-y-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-gold bg-panel-elevated'
                    : 'border-line bg-panel hover:bg-panel-hover'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p
                    className="text-lg text-gold-bright leading-snug"
                    style={{ fontFamily: dOpt.stack }}
                  >
                    {pairing.name}
                  </p>
                  {active && <Check className="w-4 h-4 text-gold shrink-0 mt-0.5" />}
                </div>
                <p
                  className="text-xs text-stone leading-relaxed"
                  style={{ fontFamily: bOpt.stack }}
                >
                  {pairing.subtitle}
                </p>
                <p
                  className="text-[11px] text-gold/90 tabular-nums pt-1 border-t border-line/60"
                  style={{ fontFamily: mOpt.stack }}
                >
                  1,250 QRK · $500.00
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Individual Font Pickers */}
      <section className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-panel border border-line rounded-lg max-w-full overflow-x-auto">
            {ROLE_TABS.map((rt) => (
              <button
                key={rt.id}
                type="button"
                onClick={() => {
                  setRoleTab(rt.id);
                  setCategory('all');
                  setSearch('');
                }}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  roleTab === rt.id
                    ? 'bg-gold text-obsidian font-semibold'
                    : 'text-stone hover:text-ivory'
                }`}
              >
                {rt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-52 sm:flex-none">
              <Search className="w-3.5 h-3.5 text-stone-dim absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search fonts…"
                aria-label="Search fonts"
                className="w-full bg-obsidian border border-line-strong rounded-lg pl-8 pr-3 py-1.5 text-xs text-ivory placeholder:text-stone-dim"
              />
            </div>

            {availableCategories.length > 2 && (
              <div className="flex items-center gap-1 flex-wrap">
                {availableCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-2.5 py-1.5 text-[11px] rounded-md border cursor-pointer transition-colors ${
                      category === cat
                        ? 'border-gold bg-gold/15 text-gold-bright font-medium'
                        : 'border-line bg-panel text-stone hover:text-ivory'
                    }`}
                  >
                    {CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <p className="text-xs text-stone-dim">
          {ROLE_TABS.find((r) => r.id === roleTab)?.description}
        </p>

        {filtered.length === 0 ? (
          <div className="border border-line bg-panel rounded-xl px-6 py-8 text-center text-sm text-stone">
            No fonts match your filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {filtered.map((opt) => {
              const selected = fontPref[roleTab] === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => selectFont(roleTab, opt)}
                  className={`text-left border rounded-xl p-4 space-y-2 transition-colors cursor-pointer ${
                    selected
                      ? 'border-gold bg-panel-elevated'
                      : 'border-line bg-panel hover:bg-panel-hover'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ivory truncate">{opt.name}</p>
                      <p className="text-[11px] text-stone-dim capitalize">{opt.category}</p>
                    </div>
                    {selected && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gold shrink-0">
                        <Check className="w-3.5 h-3.5" />
                        Active
                      </span>
                    )}
                  </div>
                  <p
                    className={`leading-snug text-gold-bright break-words ${
                      roleTab === 'display'
                        ? 'text-2xl'
                        : roleTab === 'mono'
                        ? 'text-xs tabular-nums'
                        : 'text-sm text-ivory'
                    }`}
                    style={{ fontFamily: opt.stack }}
                  >
                    {opt.sample}
                  </p>
                  <p className="text-[11px] text-stone-dim leading-relaxed">{opt.note}</p>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
