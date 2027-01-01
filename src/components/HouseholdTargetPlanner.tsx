import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_TARGET_QRK,
  formatNzd,
  formatQrk,
  PLK_PER_NCL,
  PLK_PER_QRK,
} from '../lib/economy';
import { CurrencyProvider, useCurrency, type CurrencyMode } from './CurrencyContext';
import { CurrencyValue } from './CurrencyValue';

interface HouseholdTargetPlannerProps {
  idPrefix: string;
  targetQrk: string;
  onTargetQrkChange: (next: string) => void;
  compact?: boolean;
}

const DEFAULT_PLANNING_POOL_NZD = '600';

/**
 * Inner planner controls that read the user's preferred currency mode.
 * Switching the cycle target input between QRK and NZD lets admins enter either:
 *  - QRK: the total fortnightly cycle target directly (e.g. 3,500 QRK)
 *  - NZD: the target real-dollar value per 1 NCL (100 QRK), deriving the QRK target
 *    from the optional planning pool with zero circular math.
 */
function PlannerFields({
  idPrefix,
  targetQrk,
  onTargetQrkChange,
  compact = false,
}: HouseholdTargetPlannerProps) {
  const { mode } = useCurrency();
  const [planningPoolNzd, setPlanningPoolNzd] = useState(DEFAULT_PLANNING_POOL_NZD);
  const [inputMode, setInputMode] = useState<CurrencyMode>(mode);
  const [nclNzdText, setNclNzdText] = useState('');
  const lastEmittedTargetRef = useRef<string | null>(null);
  const prevInputModeRef = useRef<CurrencyMode>(mode);

  const poolCents = Math.max(0, Math.round((Number(planningPoolNzd) || 0) * 100));
  const hasPool = poolCents > 0;
  const targetNum = Math.max(0, Number(targetQrk) || 0);
  const targetPlk = Math.round(targetNum * PLK_PER_QRK);

  const liveRateCentsPerPlk = useMemo(() => {
    if (!hasPool || targetPlk <= 0) return 0;
    return poolCents / targetPlk;
  }, [hasPool, poolCents, targetPlk]);

  const nclValueCents = Math.round(liveRateCentsPerPlk * PLK_PER_NCL);
  const exampleTaskPlk = 50 * PLK_PER_QRK;

  // Keep NZD-per-NCL field synced when switching to NZD mode or when target/pool changes externally
  useEffect(() => {
    const modeChanged = prevInputModeRef.current !== inputMode;
    prevInputModeRef.current = inputMode;

    if (inputMode !== 'nzd') return;
    if (!modeChanged && lastEmittedTargetRef.current === targetQrk) return;
    lastEmittedTargetRef.current = targetQrk;

    if (!hasPool || targetPlk <= 0) {
      setNclNzdText('');
      return;
    }
    const perNclDollars = (poolCents / targetPlk) * PLK_PER_NCL / 100;
    setNclNzdText(perNclDollars.toFixed(2).replace(/\.?0+$/, '') || '0');
  }, [inputMode, targetQrk, hasPool, poolCents, targetPlk]);

  function handlePoolChange(raw: string) {
    setPlanningPoolNzd(raw);
    const nextPoolCents = Math.max(0, Math.round((Number(raw) || 0) * 100));
    if (inputMode === 'nzd' && nextPoolCents > 0) {
      const perNcl = Number(nclNzdText);
      if (Number.isFinite(perNcl) && perNcl > 0) {
        const derivedQrk = Math.max(100, Math.round((nextPoolCents / (perNcl * 100)) * 100));
        const nextStr = String(Math.min(10000000, derivedQrk));
        lastEmittedTargetRef.current = nextStr;
        onTargetQrkChange(nextStr);
      }
    }
  }

  function handleTargetQrkInput(raw: string) {
    lastEmittedTargetRef.current = raw;
    onTargetQrkChange(raw);
  }

  function handleNclNzdInput(raw: string) {
    setNclNzdText(raw);
    if (raw === '' || !hasPool) return;
    const perNcl = Number(raw);
    if (!Number.isFinite(perNcl) || perNcl <= 0) return;
    const derivedQrk = Math.max(100, Math.round((poolCents / (perNcl * 100)) * 100));
    const nextStr = String(Math.min(10000000, derivedQrk));
    lastEmittedTargetRef.current = nextStr;
    onTargetQrkChange(nextStr);
  }

  const cannotConvertNzd = inputMode === 'nzd' && !hasPool;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
        {/* Optional planning pool in NZD */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`${idPrefix}-pool`} className="text-xs text-stone truncate">
              Est. pool per cycle (NZD)
            </label>
            <span className="text-[10px] font-mono text-stone-dim shrink-0">Optional</span>
          </div>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-stone-dim pointer-events-none">
              $
            </span>
            <input
              id={`${idPrefix}-pool`}
              type="number"
              min={0}
              step={10}
              value={planningPoolNzd}
              onChange={(e) => handlePoolChange(e.target.value)}
              placeholder="600"
              className={`w-full bg-obsidian border border-line-strong rounded-lg pl-6 pr-3 ${
                compact ? 'py-2' : 'py-2.5'
              } text-sm font-mono tabular-nums text-ivory placeholder:text-stone-dim`}
            />
          </div>
          <p className="text-[11px] font-mono text-stone-dim min-h-[16px]">
            Preview only — record real pay day later
          </p>
        </div>

        {/* Cycle target input with QRK / NZD-per-NCL toggle */}
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor={`${idPrefix}-target`} className="text-xs text-stone truncate">
              {inputMode === 'nzd' ? 'Target value per 1 NCL' : 'Cycle target (QRK)'}
            </label>
            <div
              className="inline-flex items-center rounded-md border border-line bg-obsidian p-0.5 shrink-0"
              role="group"
              aria-label="Target entry currency"
            >
              {(['qrk', 'nzd'] as const).map((unit) => (
                <button
                  key={unit}
                  type="button"
                  onClick={() => setInputMode(unit)}
                  className={`px-1.5 py-0.5 text-[10px] font-mono uppercase rounded transition-colors cursor-pointer ${
                    inputMode === unit
                      ? 'bg-gold text-obsidian font-semibold'
                      : 'text-stone-dim hover:text-ivory'
                  }`}
                >
                  {unit}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            {inputMode === 'nzd' && (
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-stone-dim pointer-events-none">
                $
              </span>
            )}
            {inputMode === 'qrk' ? (
              <input
                id={`${idPrefix}-target`}
                type="number"
                min={100}
                max={10000000}
                step={100}
                required
                value={targetQrk}
                onChange={(e) => handleTargetQrkInput(e.target.value)}
                placeholder={String(DEFAULT_TARGET_QRK)}
                className={`w-full bg-obsidian border border-line-strong rounded-lg px-3 ${
                  compact ? 'py-2' : 'py-2.5'
                } text-sm font-mono tabular-nums text-ivory placeholder:text-stone-dim`}
              />
            ) : (
              <input
                id={`${idPrefix}-target`}
                type="number"
                min={0.01}
                step={0.01}
                required
                disabled={cannotConvertNzd}
                value={nclNzdText}
                onChange={(e) => handleNclNzdInput(e.target.value)}
                placeholder={cannotConvertNzd ? 'Enter est. pool first' : '17.14'}
                className={`w-full bg-obsidian border border-line-strong rounded-lg pl-6 pr-3 ${
                  compact ? 'py-2' : 'py-2.5'
                } text-sm font-mono tabular-nums text-ivory placeholder:text-stone-dim disabled:opacity-50`}
              />
            )}
          </div>

          <p className="text-[11px] font-mono text-stone-dim min-h-[16px] tabular-nums">
            {cannotConvertNzd
              ? 'Enter an est. pool above or switch to QRK'
              : inputMode === 'qrk'
              ? hasPool && targetPlk > 0
                ? `≈ ${formatNzd(nclValueCents)} / NCL (100 QRK)`
                : 'Set an est. pool to preview NZD rate'
              : targetPlk > 0
              ? `≈ ${formatQrk(targetPlk)} cycle target`
              : 'Enter NZD value per 100 QRK'}
          </p>
        </div>
      </div>

      {/* Live dual-currency preview bar with hover/tap tooltips */}
      {liveRateCentsPerPlk > 0 && (
        <div className="rounded-lg border border-line bg-obsidian/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[11px] font-mono tabular-nums">
          <div className="flex items-center gap-1.5 text-stone">
            <span>Pool:</span>
            <span className="text-ivory">
              <CurrencyValue
                cents={poolCents}
                plk={targetPlk}
                prefer="nzd"
                rateOverride={liveRateCentsPerPlk}
                altNote="Based on your cycle target"
              />
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-stone">
            <span>Target:</span>
            <span className="text-ivory">
              <CurrencyValue
                plk={targetPlk}
                prefer="qrk"
                rateOverride={liveRateCentsPerPlk}
                altNote="Estimated pool backing this target"
              />
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-stone">
            <span>1 NCL:</span>
            <span className="text-gold-bright">
              <CurrencyValue
                cents={nclValueCents}
                plk={PLK_PER_NCL}
                rateOverride={liveRateCentsPerPlk}
                altNote="100 QRK = 1 Nucleon"
              />
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-stone">
            <span>50 QRK task:</span>
            <span className="text-ivory">
              <CurrencyValue
                plk={exampleTaskPlk}
                rateOverride={liveRateCentsPerPlk}
                altNote="Example habit value"
              />
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Reusable dual-currency cycle target section for household creation forms.
 * Uses an optional planning pool (default $600 NZD, matching the Guide baseline)
 * so creators can enter targets in either QRK or NZD (per 1 NCL) and preview
 * real-dollar equivalents (with hover/tap tooltips) before recording their first pay day.
 */
export function HouseholdTargetPlanner(props: HouseholdTargetPlannerProps) {
  return (
    <CurrencyProvider rateCentsPerPlk={0}>
      <PlannerFields {...props} />
    </CurrencyProvider>
  );
}
