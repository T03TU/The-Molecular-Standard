import { useState, type FormEvent } from 'react';
import { Check, Eye, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  THEME_OPTIONS,
  deleteCustomTheme,
  getContrastRatio,
  inferThemeMode,
  previewThemeVars,
  saveCustomTheme,
  type CustomThemeDefinition,
  type ThemeId,
  type ThemeSwatches,
} from '../lib/theme';

interface ThemeStudioProps {
  theme: ThemeId;
  customThemes: CustomThemeDefinition[];
  onThemeChange: (next: ThemeId, overrideList?: CustomThemeDefinition[]) => void;
  onCustomThemesChange: (next: CustomThemeDefinition[]) => void;
  notify: (msg: string, tone?: 'gold' | 'error' | 'sage') => void;
}

const STARTER_PRESETS: Array<{ name: string; mode: 'dark' | 'light'; swatches: ThemeSwatches }> = [
  {
    name: 'Pine Night',
    mode: 'dark',
    swatches: { bg: '#091511', panel: '#10241d', accent: '#6be5a4', text: '#ebf7f0' },
  },
  {
    name: 'Petal Glow',
    mode: 'light',
    swatches: { bg: '#fff0f6', panel: '#ffffff', accent: '#d6337c', text: '#331222' },
  },
  {
    name: 'Moss Meadow',
    mode: 'light',
    swatches: { bg: '#f1f7f2', panel: '#ffffff', accent: '#1f7a4c', text: '#13261b' },
  },
  {
    name: 'Velvet Rose',
    mode: 'dark',
    swatches: { bg: '#160b11', panel: '#23131b', accent: '#f279a6', text: '#f9ebf1' },
  },
];

export function ThemeStudio({
  theme,
  customThemes,
  onThemeChange,
  onCustomThemesChange,
  notify,
}: ThemeStudioProps) {
  const [editingId, setEditingId] = useState<`custom:${string}` | undefined>();
  const [name, setName] = useState('');
  const [mode, setMode] = useState<'dark' | 'light'>('dark');
  const [swatches, setSwatches] = useState<ThemeSwatches>({
    bg: '#0b1410',
    panel: '#12201a',
    accent: '#5fd496',
    text: '#eaf4ee',
  });
  const [previewing, setPreviewing] = useState(false);

  const contrastRatio = getContrastRatio(swatches.text, swatches.panel);
  const contrastGood = contrastRatio >= 4.5;

  function applyDraftPreview(nextSwatches: ThemeSwatches, nextMode: 'dark' | 'light', nextName = name) {
    if (!previewing) return;
    previewThemeVars(
      {
        id: editingId || 'custom:preview',
        name: nextName || 'Preview',
        mode: nextMode,
        swatches: nextSwatches,
        createdAt: Date.now(),
      },
      theme
    );
  }

  function updateSwatch(key: keyof ThemeSwatches, value: string) {
    const nextSwatches = { ...swatches, [key]: value };
    const nextMode = key === 'bg' ? inferThemeMode(value) : mode;
    setSwatches(nextSwatches);
    if (key === 'bg') setMode(nextMode);
    applyDraftPreview(nextSwatches, nextMode);
  }

  function toggleLivePreview() {
    if (previewing) {
      previewThemeVars(null, theme);
      setPreviewing(false);
    } else {
      previewThemeVars(
        {
          id: editingId || 'custom:preview',
          name: name || 'Preview',
          mode,
          swatches,
          createdAt: Date.now(),
        },
        theme
      );
      setPreviewing(true);
    }
  }

  function loadStarter(preset: (typeof STARTER_PRESETS)[number]) {
    setEditingId(undefined);
    setName(preset.name);
    setMode(preset.mode);
    setSwatches({ ...preset.swatches });
    applyDraftPreview(preset.swatches, preset.mode, preset.name);
  }

  function startEdit(def: CustomThemeDefinition) {
    setEditingId(def.id);
    setName(def.name);
    setMode(def.mode);
    setSwatches({ ...def.swatches });
    if (previewing) {
      previewThemeVars(def, theme);
    }
  }

  function resetBuilder() {
    if (previewing) {
      previewThemeVars(null, theme);
      setPreviewing(false);
    }
    setEditingId(undefined);
    setName('');
  }

  function handleSave(e: FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      notify('Please give your custom theme a name.', 'error');
      return;
    }
    const saved = saveCustomTheme({
      id: editingId,
      name: cleanName,
      mode,
      swatches,
    });
    const nextList = [saved, ...customThemes.filter((t) => t.id !== saved.id)].slice(0, 12);
    setPreviewing(false);
    onCustomThemesChange(nextList);
    onThemeChange(saved.id, nextList);
    setEditingId(undefined);
    setName('');
    notify(`Saved and activated "${saved.name}".`, 'sage');
  }

  function handleDelete(def: CustomThemeDefinition) {
    const nextList = deleteCustomTheme(def.id);
    onCustomThemesChange(nextList);
    if (theme === def.id) {
      onThemeChange('obsidian', nextList);
    }
    if (editingId === def.id) {
      resetBuilder();
    }
    notify(`Deleted custom theme "${def.name}".`, 'gold');
  }

  return (
    <div className="space-y-8">
      {/* Built-in Themes */}
      <section className="space-y-4">
        <div>
          <h2 className="font-serif text-2xl text-gold-bright">Application theme</h2>
          <p className="text-sm text-stone mt-1">
            Choose a built-in palette or design and save your own custom theme below.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
          {THEME_OPTIONS.map((opt) => {
            const selected = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setPreviewing(false);
                  onThemeChange(opt.id);
                  notify(`Switched theme to ${opt.name}.`, 'gold');
                }}
                className={`text-left border rounded-xl p-4 sm:p-5 transition-colors cursor-pointer space-y-3 ${
                  selected
                    ? 'border-gold bg-panel-elevated'
                    : 'border-line bg-panel hover:bg-panel-hover'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-serif text-xl sm:text-2xl text-gold-bright leading-tight truncate">
                      {opt.name}
                    </p>
                    <p className="text-xs text-stone-dim capitalize mt-0.5">{opt.mode} theme</p>
                  </div>
                  {selected && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-gold shrink-0">
                      <Check className="w-4 h-4" />
                      Active
                    </span>
                  )}
                </div>
                <p className="text-xs text-stone leading-relaxed">{opt.subtitle}</p>
                <div className="flex items-center gap-1.5 pt-1">
                  {[opt.swatches.bg, opt.swatches.panel, opt.swatches.accent, opt.swatches.text].map(
                    (hex, i) => (
                      <span
                        key={`${opt.id}-${i}`}
                        className="h-5 flex-1 rounded border border-black/15"
                        style={{ backgroundColor: hex }}
                        aria-hidden="true"
                      />
                    )
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Saved Custom Themes */}
      {customThemes.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="font-serif text-2xl text-gold-bright">Your saved themes</h2>
            <p className="text-xs text-stone-dim mt-0.5">
              Stored privately on this device. Tap any theme to apply it.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {customThemes.map((def) => {
              const selected = theme === def.id;
              return (
                <div
                  key={def.id}
                  className={`border rounded-xl p-4 space-y-3 transition-colors ${
                    selected ? 'border-gold bg-panel-elevated' : 'border-line bg-panel'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewing(false);
                      onThemeChange(def.id);
                      notify(`Switched theme to ${def.name}.`, 'gold');
                    }}
                    className="w-full text-left space-y-3 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-serif text-xl text-gold-bright leading-tight truncate">
                          {def.name}
                        </p>
                        <p className="text-xs text-stone-dim capitalize mt-0.5">
                          Custom · {def.mode}
                        </p>
                      </div>
                      {selected && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-gold shrink-0">
                          <Check className="w-4 h-4" />
                          Active
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[def.swatches.bg, def.swatches.panel, def.swatches.accent, def.swatches.text].map(
                        (hex, i) => (
                          <span
                            key={`${def.id}-${i}`}
                            className="h-5 flex-1 rounded border border-black/15"
                            style={{ backgroundColor: hex }}
                            aria-hidden="true"
                          />
                        )
                      )}
                    </div>
                  </button>

                  <div className="flex items-center justify-end gap-3 pt-2 border-t border-line/60">
                    <button
                      type="button"
                      onClick={() => startEdit(def)}
                      className="inline-flex items-center gap-1 text-xs text-gold hover:text-gold-bright cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(def)}
                      className="inline-flex items-center gap-1 text-xs text-terracotta hover:underline cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Custom Theme Builder */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 border border-line bg-panel rounded-xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl text-gold-bright">
                {editingId ? 'Edit custom theme' : 'Create custom theme'}
              </h2>
              <p className="text-xs text-stone-dim mt-0.5">
                Pick four colors to generate a complete palette with matched borders and contrast.
              </p>
            </div>
            <button
              type="button"
              onClick={toggleLivePreview}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                previewing
                  ? 'border-gold bg-gold/15 text-gold-bright'
                  : 'border-line-strong text-stone hover:text-ivory'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{previewing ? 'Previewing live' : 'Preview live'}</span>
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-xs text-stone-dim">Start from an inspiration</p>
            <div className="flex flex-wrap gap-2">
              {STARTER_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => loadStarter(preset)}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-line bg-obsidian text-xs text-ivory hover:border-gold cursor-pointer transition-colors"
                >
                  <span
                    className="w-3 h-3 rounded-full border border-black/20"
                    style={{ backgroundColor: preset.swatches.accent }}
                    aria-hidden="true"
                  />
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="customThemeName" className="block text-xs text-stone mb-1.5">
                Theme name
              </label>
              <input
                id="customThemeName"
                type="text"
                required
                maxLength={32}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Emerald Gold"
                className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2 text-sm text-ivory"
              />
            </div>
            <div>
              <span className="block text-xs text-stone mb-1.5">Base mode</span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-obsidian border border-line-strong rounded-lg">
                {(['dark', 'light'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMode(m);
                      applyDraftPreview(swatches, m);
                    }}
                    className={`py-1.5 text-xs font-medium rounded capitalize cursor-pointer transition-colors ${
                      mode === m ? 'bg-gold text-obsidian' : 'text-stone hover:text-ivory'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(
              [
                ['bg', 'Background'],
                ['panel', 'Surface'],
                ['accent', 'Accent'],
                ['text', 'Text ink'],
              ] as Array<[keyof ThemeSwatches, string]>
            ).map(([key, label]) => (
              <label
                key={key}
                className="block border border-line bg-obsidian rounded-lg p-3 space-y-2 cursor-pointer"
              >
                <span className="block text-xs text-stone">{label}</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={swatches[key]}
                    onChange={(e) => updateSwatch(key, e.target.value)}
                    className="w-8 h-8 rounded border border-line bg-transparent cursor-pointer shrink-0"
                    aria-label={`${label} color`}
                  />
                  <span className="font-mono text-[11px] uppercase text-ivory truncate">
                    {swatches[key]}
                  </span>
                </div>
              </label>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
            <span className={`text-xs font-mono tabular-nums ${contrastGood ? 'text-sage' : 'text-terracotta'}`}>
              Text contrast: {contrastRatio.toFixed(1)}:1 {contrastGood ? '(readable)' : '(increase contrast)'}
            </span>
            <div className="flex items-center gap-2">
              {editingId && (
                <button
                  type="button"
                  onClick={resetBuilder}
                  className="px-3.5 py-2 text-xs text-stone hover:text-ivory cursor-pointer"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{editingId ? 'Update & apply' : 'Save & apply'}</span>
              </button>
            </div>
          </div>
        </form>

        {/* Mini live swatch preview */}
        <div
          className="lg:col-span-5 rounded-xl border p-5 space-y-4 transition-colors"
          style={{
            backgroundColor: swatches.bg,
            borderColor: swatches.accent,
            color: swatches.text,
          }}
        >
          <p className="text-[11px] uppercase tracking-[0.16em]" style={{ color: swatches.accent }}>
            Live preview
          </p>
          <div
            className="rounded-xl p-4 space-y-3 border"
            style={{
              backgroundColor: swatches.panel,
              borderColor: `${swatches.accent}44`,
            }}
          >
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-serif text-2xl leading-tight" style={{ color: swatches.text }}>
                {name.trim() || 'Custom Standard'}
              </p>
              <span className="font-mono text-xs tabular-nums" style={{ color: swatches.accent }}>
                +60 QRK
              </span>
            </div>
            <p className="text-xs leading-relaxed opacity-80" style={{ color: swatches.text }}>
              Every task claim, wallet figure, and chart automatically adopts your palette.
            </p>
            <div className="flex items-center gap-2 pt-1">
              <span
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold"
                style={{
                  backgroundColor: swatches.accent,
                  color: inferThemeMode(swatches.accent) === 'light' ? '#121212' : '#ffffff',
                }}
              >
                Primary action
              </span>
              <span
                className="px-3.5 py-1.5 rounded-lg text-xs border"
                style={{ borderColor: `${swatches.accent}66`, color: swatches.text }}
              >
                Secondary
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
