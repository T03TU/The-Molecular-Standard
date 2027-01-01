import { useEffect, useRef, useState } from 'react';
import { formatNzd, formatQrk, PLK_PER_QRK } from '../lib/economy';
import { useCurrency, type CurrencyMode } from './CurrencyContext';

interface DualCurrencyInputProps {
  id: string;
  label: string;
  /** Canonical unit stored by the parent form ('qrk' means number is in QRK; 'nzd' means number is in NZD dollars). */
  canonicalUnit: CurrencyMode;
  /** Current canonical value as a numeric string (e.g. '50' or '12.50'). */
  value: string;
  onChange: (canonicalValue: string) => void;
  min?: number;
  max?: number;
  step?: number;
  required?: boolean;
  placeholder?: string;
  className?: string;
  compact?: boolean;
}

export function DualCurrencyInput({
  id,
  label,
  canonicalUnit,
  value,
  onChange,
  min = 0,
  max,
  step,
  required = false,
  placeholder,
  className = '',
  compact = false,
}: DualCurrencyInputProps) {
  const { mode, hasRate, qrkToNzd, nzdToQrk } = useCurrency();
  const [inputMode, setInputMode] = useState<CurrencyMode>(mode);
  const [localText, setLocalText] = useState('');
  const lastEmittedRef = useRef<string | null>(null);
  const prevInputModeRef = useRef<CurrencyMode>(mode);

  // Follow the global header currency toggle whenever the user flips it
  useEffect(() => {
    setInputMode(mode);
  }, [mode]);

  // Keep visible input text synced with parent's canonical value when switching modes or resetting externally
  useEffect(() => {
    const modeChanged = prevInputModeRef.current !== inputMode;
    prevInputModeRef.current = inputMode;

    if (!modeChanged && lastEmittedRef.current === value) {
      return;
    }
    lastEmittedRef.current = value;

    if (value === '' || value === undefined) {
      setLocalText('');
      return;
    }
    const num = Number(value);
    if (!Number.isFinite(num)) {
      setLocalText(value);
      return;
    }
    if (inputMode === canonicalUnit) {
      setLocalText(value);
    } else if (hasRate) {
      const converted = canonicalUnit === 'qrk' ? qrkToNzd(num) : nzdToQrk(num);
      const formatted = converted.toFixed(2).replace(/\.?0+$/, '');
      setLocalText(formatted === '' ? '0' : formatted);
    } else {
      setLocalText('');
    }
  }, [value, inputMode, canonicalUnit, hasRate, qrkToNzd, nzdToQrk]);

  function handleTextChange(raw: string) {
    setLocalText(raw);
    if (raw === '') {
      lastEmittedRef.current = '';
      onChange('');
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) return;

    if (inputMode === canonicalUnit) {
      lastEmittedRef.current = raw;
      onChange(raw);
    } else if (hasRate) {
      const converted = inputMode === 'nzd' ? nzdToQrk(parsed) : qrkToNzd(parsed);
      const next = String(Math.round(converted * 100) / 100);
      lastEmittedRef.current = next;
      onChange(next);
    }
  }

  const canonicalNum = Number(value);
  const showPreview = value !== '' && Number.isFinite(canonicalNum) && canonicalNum >= 0;
  const altUnitLabel = inputMode === 'qrk' ? 'NZD' : 'QRK';

  let previewText = '';
  if (showPreview) {
    if (inputMode === 'qrk') {
      const nzdCents =
        canonicalUnit === 'nzd'
          ? Math.round(canonicalNum * 100)
          : Math.round(qrkToNzd(canonicalNum) * 100);
      previewText = hasRate || canonicalUnit === 'nzd' ? `≈ ${formatNzd(nzdCents)} NZD` : 'No rate yet';
    } else {
      const plk =
        canonicalUnit === 'qrk'
          ? Math.round(canonicalNum * PLK_PER_QRK)
          : Math.round(nzdToQrk(canonicalNum) * PLK_PER_QRK);
      previewText = hasRate || canonicalUnit === 'qrk' ? `≈ ${formatQrk(plk)}` : 'No rate yet';
    }
  }

  const cannotConvert = inputMode !== canonicalUnit && !hasRate;
  const effectiveStep = inputMode === 'nzd' ? 0.01 : step ?? 0.01;
  const effectiveMin = inputMode === canonicalUnit ? min : 0;
  const effectiveMax = inputMode === canonicalUnit ? max : undefined;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs text-stone truncate">
          {label}
        </label>
        <div
          className="inline-flex items-center rounded-md border border-line bg-obsidian p-0.5 shrink-0"
          role="group"
          aria-label={`Input currency for ${label}`}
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
        <input
          id={id}
          type="number"
          min={effectiveMin}
          max={effectiveMax}
          step={effectiveStep}
          required={required}
          disabled={cannotConvert}
          value={localText}
          onChange={(e) => handleTextChange(e.target.value)}
          placeholder={
            cannotConvert
              ? `Record pay day first`
              : placeholder ?? (inputMode === 'nzd' ? '0.00' : '0')
          }
          className={`w-full bg-obsidian border border-line-strong rounded-lg ${
            inputMode === 'nzd' ? 'pl-6 pr-3' : 'px-3'
          } ${compact ? 'py-2' : 'py-2.5'} text-sm font-mono tabular-nums text-ivory placeholder:text-stone-dim disabled:opacity-50 ${className}`}
        />
      </div>

      <p className="text-[11px] font-mono text-stone-dim min-h-[16px] tabular-nums">
        {cannotConvert
          ? `Switch to ${canonicalUnit.toUpperCase()} or record a pay day to convert`
          : showPreview
          ? previewText
          : `Enter in ${inputMode.toUpperCase()} (${altUnitLabel} shown live)`}
      </p>
    </div>
  );
}
