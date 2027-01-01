import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Compass,
  Lightbulb,
  X,
} from 'lucide-react';
import type { AppView, MemberRole } from '../types';
import { TUTORIAL_STEPS } from '../lib/tutorialSteps';

type LearningLens = 'both' | 'first-principles' | 'feynman';

interface TutorialOverlayProps {
  open: boolean;
  userRole: MemberRole;
  onNavigateView: (view: AppView) => void;
  onComplete: () => void;
}

export function TutorialOverlay({
  open,
  userRole,
  onNavigateView,
  onComplete,
}: TutorialOverlayProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [lens, setLens] = useState<LearningLens>('both');

  const step = TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;

  // Reset to step 0 whenever reopened
  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

  // Sync the live background view to match the current tutorial step
  useEffect(() => {
    if (!open || !step) return;
    if (step.adminOnlyView && userRole !== 'admin') {
      onNavigateView('dashboard');
    } else {
      onNavigateView(step.view);
    }
  }, [open, step, userRole, onNavigateView]);

  // Keyboard navigation (Left / Right / Escape)
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onComplete();
      if (e.key === 'ArrowRight') {
        setStepIndex((i) => Math.min(TUTORIAL_STEPS.length - 1, i + 1));
      }
      if (e.key === 'ArrowLeft') {
        setStepIndex((i) => Math.max(0, i - 1));
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onComplete]);

  if (!open || !step) return null;

  function goNext() {
    if (isLast) {
      onComplete();
    } else {
      setStepIndex((i) => Math.min(TUTORIAL_STEPS.length - 1, i + 1));
    }
  }

  function goPrev() {
    setStepIndex((i) => Math.max(0, i - 1));
  }

  const pct = Math.round(((stepIndex + 1) / TUTORIAL_STEPS.length) * 100);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/68 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutorial-title"
    >
      <div className="w-full max-w-3xl max-h-[88dvh] flex flex-col border border-line-strong bg-panel rounded-2xl shadow-2xl overflow-hidden">
        {/* Progress bar */}
        <div className="h-1 w-full bg-obsidian">
          <div
            className="h-full transition-all duration-300"
            style={{ width: `${pct}%`, backgroundColor: 'var(--color-gold)' }}
          />
        </div>

        {/* Header */}
        <div className="px-6 pt-5 pb-4 border-b border-line flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-dim">
              <span className="text-gold font-medium tracking-[0.14em] uppercase">
                Guided Tutorial
              </span>
              <span>·</span>
              <span className="font-mono tabular-nums">
                Step {stepIndex + 1} of {TUTORIAL_STEPS.length}
              </span>
              {step.adminOnlyView && userRole !== 'admin' && (
                <>
                  <span>·</span>
                  <span>Admin view overview</span>
                </>
              )}
            </div>
            <h2
              id="tutorial-title"
              className="font-serif text-3xl sm:text-4xl text-gold-bright leading-tight mt-1"
            >
              {step.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onComplete}
            className="p-1.5 text-stone hover:text-ivory cursor-pointer shrink-0"
            aria-label="Close tutorial"
            title="Close tutorial (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* What you can do + Why */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            <div className="md:col-span-7 space-y-2">
              <p className="text-xs font-medium uppercase tracking-wider text-stone-dim">
                What you can do here
              </p>
              <ul className="space-y-1.5 text-sm text-ivory">
                {step.whatYouCanDo.map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-gold shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="md:col-span-5 border border-line bg-obsidian/70 rounded-xl p-4 space-y-1.5 h-fit">
              <p className="text-xs font-medium uppercase tracking-wider text-gold">
                Why it matters
              </p>
              <p className="text-sm text-stone leading-relaxed">{step.whyItMatters}</p>
            </div>
          </div>

          {/* Learning lens switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-line">
            <p className="text-xs text-stone-dim">Learn by example</p>
            <div className="flex items-center gap-1 p-1 bg-obsidian border border-line rounded-lg">
              {([
                ['both', 'Both methods'],
                ['first-principles', 'First Principles'],
                ['feynman', 'Feynman Technique'],
              ] as Array<[LearningLens, string]>).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setLens(val)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    lens === val ? 'bg-gold text-obsidian' : 'text-stone hover:text-ivory'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Method cards */}
          <div
            className={`grid grid-cols-1 gap-4 ${
              lens === 'both' ? 'md:grid-cols-2' : ''
            }`}
          >
            {(lens === 'both' || lens === 'first-principles') && (
              <div className="border border-line bg-panel-elevated rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-gold-bright">
                  <Compass className="w-4 h-4 text-gold shrink-0" />
                  <h3 className="font-serif text-xl">First Principles</h3>
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] uppercase tracking-wider text-stone-dim">
                    Fundamental truth
                  </p>
                  <p className="text-sm text-ivory leading-relaxed">
                    {step.firstPrinciples.coreTruth}
                  </p>
                </div>
                <div className="space-y-1 border-t border-line pt-2.5">
                  <p className="text-[11px] uppercase tracking-wider text-stone-dim">
                    Worked example
                  </p>
                  <p className="text-xs text-stone leading-relaxed">
                    {step.firstPrinciples.example}
                  </p>
                </div>
              </div>
            )}

            {(lens === 'both' || lens === 'feynman') && (
              <div className="border border-line bg-panel-elevated rounded-xl p-5 space-y-3">
                <div className="flex items-center gap-2 text-gold-bright">
                  <Lightbulb className="w-4 h-4 text-gold shrink-0" />
                  <h3 className="font-serif text-xl">Feynman Technique</h3>
                </div>
                <div className="space-y-1">
                  <p className="text-[11px] uppercase tracking-wider text-stone-dim">
                    Plain-English explanation
                  </p>
                  <p className="text-sm text-ivory leading-relaxed">
                    {step.feynman.plainExplanation}
                  </p>
                </div>
                <div className="space-y-1 border-t border-line pt-2.5">
                  <p className="text-[11px] uppercase tracking-wider text-stone-dim">
                    Everyday analogy
                  </p>
                  <p className="text-xs text-stone leading-relaxed">{step.feynman.analogy}</p>
                </div>
                <div className="space-y-1 border-t border-line pt-2.5">
                  <p className="text-[11px] uppercase tracking-wider text-sage">
                    Check yourself
                  </p>
                  <p className="text-xs text-ivory leading-relaxed">
                    {step.feynman.quickCheck}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Step jump dots */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2">
            {TUTORIAL_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIndex(idx)}
                className={`px-2 py-1 rounded text-[11px] font-mono transition-colors cursor-pointer ${
                  idx === stepIndex
                    ? 'bg-gold/18 text-gold-bright border border-gold/45'
                    : 'text-stone-dim hover:text-ivory border border-transparent'
                }`}
                title={s.title}
              >
                {idx + 1}. {s.shortLabel ?? s.title.split(':')[0].split('&')[0].trim()}
              </button>
            ))}
          </div>
        </div>

        {/* Footer controls */}
        <div className="px-6 py-4 border-t border-line bg-obsidian/50 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onComplete}
            className="text-xs text-stone hover:text-ivory cursor-pointer whitespace-nowrap"
          >
            {isLast ? 'Close' : 'Skip tutorial'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goPrev}
              disabled={isFirst}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-line-strong text-ivory text-xs font-medium rounded-lg hover:bg-panel-hover transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              onClick={goNext}
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer whitespace-nowrap"
            >
              {isLast ? (
                <>
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Finish tutorial</span>
                </>
              ) : (
                <>
                  <span>Next step</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
