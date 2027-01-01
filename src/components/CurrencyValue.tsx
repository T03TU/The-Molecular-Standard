import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { formatNzd, formatQrk } from '../lib/economy';
import { useCurrency } from './CurrencyContext';

interface CurrencyValueProps {
  /** Canonical token amount in Plancks (100 PLK = 1 QRK). */
  plk?: number;
  /** Canonical real-currency amount in NZD cents. */
  cents?: number;
  /** Display prefix (e.g. '+', '−', 'ℏ '). */
  prefix?: string;
  /** Display suffix (e.g. ' / NCL'). */
  suffix?: string;
  /** Force a display unit or follow the global QRK/NZD toggle ('auto'). */
  prefer?: 'auto' | 'qrk' | 'nzd';
  /** Include 'QRK' unit label when rendering tokens (defaults to true). */
  showUnit?: boolean;
  /** Optional explicit locked cents override for tooltip/conversion on historical payouts. */
  lockedCents?: number;
  /** Optional custom exchange rate (cents per PLK) for simulated/example tables. */
  rateOverride?: number;
  /** Optional helper line inside the tooltip. */
  altNote?: string;
  className?: string;
}

export function CurrencyValue({
  plk,
  cents,
  prefix = '',
  suffix = '',
  prefer = 'auto',
  showUnit = true,
  lockedCents,
  rateOverride,
  altNote,
  className = '',
}: CurrencyValueProps) {
  const { mode, rateCentsPerPlk: ctxRate } = useCurrency();
  const rateCentsPerPlk =
    typeof rateOverride === 'number' && Number.isFinite(rateOverride) && rateOverride >= 0
      ? rateOverride
      : ctxRate;
  const hasRate = rateCentsPerPlk > 0;
  const triggerRef = useRef<HTMLSpanElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const tooltipId = useId();
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number; placeBelow: boolean } | null>(null);

  const hasPlk = typeof plk === 'number' && Number.isFinite(plk);
  const hasCents = typeof cents === 'number' && Number.isFinite(cents);
  const activeUnit = prefer === 'auto' ? mode : prefer;

  // Compute canonical pair
  const resolvedPlk = hasPlk
    ? plk!
    : hasCents && hasRate
    ? Math.round(cents! / rateCentsPerPlk)
    : null;

  const resolvedCents =
    typeof lockedCents === 'number'
      ? lockedCents
      : hasCents
      ? cents!
      : hasPlk
      ? Math.round(plk! * rateCentsPerPlk)
      : null;

  let primaryText = '—';
  let altLabel = '';
  let altText = '';

  if (activeUnit === 'nzd') {
    if (resolvedCents !== null && (hasCents || typeof lockedCents === 'number' || hasRate)) {
      primaryText = `${prefix}${formatNzd(resolvedCents)}${suffix}`;
    } else if (hasPlk) {
      // No rate yet: keep showing QRK cleanly with clear tooltip
      primaryText = `${prefix}${formatQrk(plk!, showUnit)}${suffix}`;
    }

    if (resolvedPlk !== null) {
      altLabel = 'In-house currency';
      altText = `${prefix}${formatQrk(resolvedPlk, true)}${suffix}`;
    } else {
      altLabel = 'In-house currency';
      altText = 'No rate yet (record a pay day)';
    }
  } else {
    if (resolvedPlk !== null && (hasPlk || hasRate)) {
      primaryText = `${prefix}${formatQrk(resolvedPlk, showUnit)}${suffix}`;
    } else if (hasCents) {
      primaryText = `${prefix}${formatNzd(cents!)}${suffix}`;
    }

    if (resolvedCents !== null && (hasCents || typeof lockedCents === 'number' || hasRate)) {
      altLabel = 'Actual currency (NZD)';
      altText = `${prefix}${formatNzd(resolvedCents)}${suffix}`;
    } else {
      altLabel = 'Actual currency (NZD)';
      altText = 'No rate yet (record a pay day)';
    }
  }

  // Handle edge case where user displays NZD with no rate and primary fell back to QRK
  if (activeUnit === 'nzd' && !hasCents && typeof lockedCents !== 'number' && !hasRate && hasPlk) {
    altLabel = 'Actual currency (NZD)';
    altText = '$0.00 (record a pay day for rate)';
  }
  if (activeUnit === 'qrk' && !hasPlk && !hasRate && hasCents) {
    altLabel = 'In-house currency';
    altText = '— QRK (record a pay day for rate)';
  }

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estimatedWidth = 210;
    const center = rect.left + rect.width / 2;
    const clampedLeft = Math.max(
      12 + estimatedWidth / 2,
      Math.min(window.innerWidth - 12 - estimatedWidth / 2, center)
    );
    const placeBelow = rect.top < 78;
    setPos({
      top: placeBelow ? rect.bottom + 8 : rect.top - 8,
      left: clampedLeft,
      placeBelow,
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const handleScrollOrResize = () => {
      if (pinned) {
        setPinned(false);
        setOpen(false);
      } else {
        updatePosition();
      }
    };
    const handleOutside = (ev: MouseEvent | TouchEvent) => {
      const target = ev.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !tipRef.current?.contains(target)
      ) {
        setPinned(false);
        setOpen(false);
      }
    };
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [open, pinned, updatePosition]);

  const handleClick = (e: ReactMouseEvent<HTMLSpanElement>) => {
    e.stopPropagation();
    if (pinned) {
      setPinned(false);
      setOpen(false);
    } else {
      updatePosition();
      setPinned(true);
      setOpen(true);
    }
  };

  return (
    <>
      <span
        ref={triggerRef}
        tabIndex={0}
        role="button"
        aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={() => {
          updatePosition();
          setOpen(true);
        }}
        onMouseLeave={() => {
          if (!pinned) setOpen(false);
        }}
        onFocus={() => {
          updatePosition();
          setOpen(true);
        }}
        onBlur={() => {
          if (!pinned) setOpen(false);
        }}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            if (open) {
              setPinned(false);
              setOpen(false);
            } else {
              updatePosition();
              setPinned(true);
              setOpen(true);
            }
          } else if (e.key === 'Escape') {
            setPinned(false);
            setOpen(false);
          }
        }}
        className={`inline-block underline decoration-dotted decoration-gold/45 underline-offset-4 cursor-help touch-manipulation focus:outline-none focus:decoration-gold-bright ${className}`}
      >
        {primaryText}
      </span>

      {open &&
        pos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tipRef}
            id={tooltipId}
            role="tooltip"
            style={{
              position: 'fixed',
              top: pos.top,
              left: pos.left,
              transform: pos.placeBelow ? 'translate(-50%, 0)' : 'translate(-50%, -100%)',
              zIndex: 9999,
            }}
            className="pointer-events-auto max-w-[240px] rounded-lg border border-gold/40 bg-panel-elevated px-3 py-2 text-left shadow-2xl"
          >
            <p className="text-[10px] font-medium uppercase tracking-[0.14em] text-stone-dim leading-tight">
              {altLabel}
            </p>
            <p className="font-mono text-xs font-medium text-gold-bright tabular-nums mt-0.5 whitespace-nowrap">
              {altText}
            </p>
            {altNote && (
              <p className="text-[10px] text-stone mt-1 leading-snug">{altNote}</p>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
