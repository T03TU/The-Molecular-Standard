import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { PLK_PER_QRK } from '../lib/economy';

export type CurrencyMode = 'qrk' | 'nzd';

const STORAGE_KEY = 'ms_currency_mode';

function readInitialMode(): CurrencyMode {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === 'nzd' ? 'nzd' : 'qrk';
  } catch {
    return 'qrk';
  }
}

interface CurrencyContextValue {
  mode: CurrencyMode;
  setMode: (next: CurrencyMode) => void;
  toggleMode: () => void;
  rateCentsPerPlk: number;
  hasRate: boolean;
  plkToCents: (plk: number) => number;
  centsToPlk: (cents: number) => number;
  qrkToNzd: (qrk: number) => number;
  nzdToQrk: (nzd: number) => number;
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({
  rateCentsPerPlk,
  children,
}: {
  rateCentsPerPlk: number;
  children: ReactNode;
}) {
  const [mode, setModeState] = useState<CurrencyMode>(readInitialMode);

  const setMode = useCallback((next: CurrencyMode) => {
    setModeState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleMode = useCallback(() => {
    setMode(mode === 'qrk' ? 'nzd' : 'qrk');
  }, [mode, setMode]);

  const safeRate = rateCentsPerPlk > 0 ? rateCentsPerPlk : 0;

  const value = useMemo<CurrencyContextValue>(() => {
    const hasRate = safeRate > 0;
    return {
      mode,
      setMode,
      toggleMode,
      rateCentsPerPlk: safeRate,
      hasRate,
      plkToCents: (plk: number) => Math.round(plk * safeRate),
      centsToPlk: (cents: number) => (hasRate ? Math.round(cents / safeRate) : 0),
      qrkToNzd: (qrk: number) => (qrk * PLK_PER_QRK * safeRate) / 100,
      nzdToQrk: (nzd: number) => (hasRate ? (nzd * 100) / (safeRate * PLK_PER_QRK) : 0),
    };
  }, [mode, setMode, toggleMode, safeRate]);

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

const FALLBACK_CTX: CurrencyContextValue = {
  mode: 'qrk',
  setMode: () => {},
  toggleMode: () => {},
  rateCentsPerPlk: 0,
  hasRate: false,
  plkToCents: () => 0,
  centsToPlk: () => 0,
  qrkToNzd: () => 0,
  nzdToQrk: () => 0,
};

export function useCurrency(): CurrencyContextValue {
  return useContext(CurrencyContext) ?? FALLBACK_CTX;
}
