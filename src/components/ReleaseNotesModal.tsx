import { useEffect } from 'react';
import { X } from 'lucide-react';
import {
  APP_VERSION,
  APP_VERSION_TAG,
  RELEASES,
  SEMVER_GUIDE,
  type ChangeCategory,
} from '../lib/releases';

interface ReleaseNotesModalProps {
  open: boolean;
  onClose: () => void;
}

const CATEGORY_TONES: Record<ChangeCategory, string> = {
  Added: 'text-sage',
  Changed: 'text-gold',
  Fixed: 'text-ivory',
  Security: 'text-terracotta',
};

export function ReleaseNotesModal({ open, onClose }: ReleaseNotesModalProps) {
  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-black/75"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="release-notes-title"
        className="relative z-10 w-full max-w-2xl border border-line-strong bg-panel rounded-xl p-5 sm:p-7 max-h-[88dvh] overflow-y-auto overscroll-contain space-y-6"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-[0.16em] uppercase text-gold">
              Release Notes · Semantic Versioning
            </p>
            <h2
              id="release-notes-title"
              className="font-serif text-3xl text-gold-bright mt-1 leading-tight"
            >
              The Molecular Standard {APP_VERSION_TAG}
            </h2>
            <p className="text-xs text-stone mt-1">
              Current build <span className="font-mono tabular-nums text-ivory">{APP_VERSION}</span> · Version history synced with repository changelog
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-stone hover:text-ivory cursor-pointer shrink-0"
            aria-label="Close release notes"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Concise SemVer Legend */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 border-b border-line/70 pb-5">
          {SEMVER_GUIDE.map((item) => (
            <div key={item.label} className="space-y-0.5">
              <p className="font-mono text-xs text-gold font-medium">{item.label}</p>
              <p className="text-xs text-stone-dim leading-relaxed">{item.rule}</p>
            </div>
          ))}
        </div>

        {/* Chronological Release History */}
        <div className="space-y-6">
          {RELEASES.map((release, idx) => {
            const isCurrent = release.version === APP_VERSION;
            return (
              <section
                key={release.version}
                className={idx > 0 ? 'pt-6 border-t border-line' : ''}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono text-sm font-semibold tabular-nums text-gold-bright">
                      v{release.version}
                    </span>
                    <h3 className="font-serif text-2xl text-ivory leading-snug">
                      {release.title}
                    </h3>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-stone-dim whitespace-nowrap">
                    {release.date}
                    {isCurrent ? ' · Current release' : ''}
                  </span>
                </div>
                <p className="text-sm text-stone mb-4 leading-relaxed">{release.summary}</p>
                <ul className="space-y-2.5">
                  {release.changes.map((change, i) => (
                    <li
                      key={`${release.version}-${i}`}
                      className="grid grid-cols-1 sm:grid-cols-[72px_1fr] gap-1 sm:gap-3 text-sm leading-relaxed"
                    >
                      <span
                        className={`font-mono text-xs font-medium ${CATEGORY_TONES[change.category]}`}
                      >
                        {change.category}
                      </span>
                      <span className="text-ivory/90">{change.text}</span>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>

        <div className="pt-4 border-t border-line flex items-center justify-between gap-3">
          <p className="text-xs text-stone-dim">
            Full version history is also maintained in <span className="font-mono text-stone">CHANGELOG.md</span>.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
