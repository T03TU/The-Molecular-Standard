import { useCallback, useEffect, useRef, useState } from 'react';
import { Delete, Fingerprint, KeyRound, Lock, LogOut, ShieldCheck } from 'lucide-react';
import {
  enableBiometricUnlock,
  getAppLockConfig,
  getLockoutRemainingSeconds,
  isBiometricsSupported,
  markAppLockPrompted,
  setPinLock,
  verifyBiometricUnlock,
  verifyPinLock,
} from '../lib/appLock';
import { Emblem } from './AuthGate';

interface AppLockScreenProps {
  uid: string;
  displayName: string;
  mode: 'setup' | 'unlock';
  onUnlocked: () => void;
  onSkipSetup?: () => void;
  onSignOutReset: () => Promise<void>;
  notify: (msg: string, tone?: 'gold' | 'error' | 'sage') => void;
}

type SetupPhase = 'enter' | 'confirm' | 'biometrics';

export function AppLockScreen({
  uid,
  displayName,
  mode,
  onUnlocked,
  onSkipSetup,
  onSignOutReset,
  notify,
}: AppLockScreenProps) {
  const existingCfg = getAppLockConfig(uid);
  const [pinLengthChoice, setPinLengthChoice] = useState<4 | 6>(
    existingCfg?.pinLength === 6 ? 6 : 4
  );
  const [setupPhase, setSetupPhase] = useState<SetupPhase>('enter');
  const [firstPin, setFirstPin] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [lockoutSecs, setLockoutSecs] = useState(() =>
    mode === 'unlock' ? getLockoutRemainingSeconds(uid) : 0
  );
  const [bioSupported, setBioSupported] = useState(false);
  const [bioEnabled, setBioEnabled] = useState(Boolean(existingCfg?.biometricCredentialId));
  const autoBioTried = useRef(false);

  const targetLen = mode === 'unlock' ? existingCfg?.pinLength ?? 4 : pinLengthChoice;
  const maxDots = mode === 'unlock' && targetLen === 5 ? 5 : targetLen;
  const canSubmitVariable = mode === 'unlock' && targetLen > 4 && pin.length >= 4;

  useEffect(() => {
    let active = true;
    void isBiometricsSupported().then((ok) => {
      if (active) setBioSupported(ok);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (lockoutSecs <= 0) return;
    const t = window.setInterval(() => {
      const rem = getLockoutRemainingSeconds(uid);
      setLockoutSecs(rem);
      if (rem <= 0) setError('');
    }, 500);
    return () => window.clearInterval(t);
  }, [lockoutSecs, uid]);

  const handleBiometricUnlock = useCallback(async () => {
    if (busy || lockoutSecs > 0) return;
    setBusy(true);
    setError('');
    const res = await verifyBiometricUnlock(uid);
    setBusy(false);
    if (res.ok) {
      notify('Unlocked with biometrics.', 'sage');
      onUnlocked();
    } else {
      setError(res.error);
    }
  }, [busy, lockoutSecs, uid, notify, onUnlocked]);

  // Offer biometric unlock once automatically on unlock screen when configured
  useEffect(() => {
    if (mode !== 'unlock' || !bioSupported || !bioEnabled || lockoutSecs > 0) return;
    if (autoBioTried.current) return;
    autoBioTried.current = true;
    const timer = window.setTimeout(() => {
      void handleBiometricUnlock();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [mode, bioSupported, bioEnabled, lockoutSecs, handleBiometricUnlock]);

  const submitUnlockPin = useCallback(
    async (candidate: string) => {
      if (busy || lockoutSecs > 0) return;
      setBusy(true);
      setError('');
      try {
        const res = await verifyPinLock(uid, candidate);
        if (res.ok) {
          onUnlocked();
          return;
        }
        setPin('');
        setError(res.error);
        if (res.lockedOutSeconds > 0) {
          setLockoutSecs(res.lockedOutSeconds);
        }
      } finally {
        setBusy(false);
      }
    },
    [busy, lockoutSecs, uid, onUnlocked]
  );

  const handleDigit = useCallback(
    async (digit: string) => {
      if (busy || lockoutSecs > 0 || setupPhase === 'biometrics') return;
      setError('');
      if (pin.length >= maxDots) return;
      const next = pin + digit;
      setPin(next);

      if (next.length < maxDots) return;

      if (mode === 'unlock') {
        await submitUnlockPin(next);
        return;
      }

      // Setup flow
      if (setupPhase === 'enter') {
        setFirstPin(next);
        setPin('');
        setSetupPhase('confirm');
        return;
      }

      if (setupPhase === 'confirm') {
        if (next !== firstPin) {
          setError('PINs did not match. Please try again.');
          setPin('');
          setFirstPin('');
          setSetupPhase('enter');
          return;
        }
        setBusy(true);
        try {
          await setPinLock(uid, next);
          setBioEnabled(Boolean(getAppLockConfig(uid)?.biometricCredentialId));
          const supported = await isBiometricsSupported();
          setBioSupported(supported);
          if (supported) {
            setSetupPhase('biometrics');
          } else {
            notify('Quick unlock PIN saved on this device.', 'sage');
            onUnlocked();
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not save PIN.');
          setPin('');
          setFirstPin('');
          setSetupPhase('enter');
        } finally {
          setBusy(false);
        }
      }
    },
    [busy, lockoutSecs, setupPhase, pin, maxDots, mode, submitUnlockPin, firstPin, uid, notify, onUnlocked]
  );

  const handleBackspace = useCallback(() => {
    if (busy || lockoutSecs > 0) return;
    setError('');
    setPin((prev) => prev.slice(0, -1));
  }, [busy, lockoutSecs]);

  // Support hardware keyboard on desktop
  useEffect(() => {
    if (setupPhase === 'biometrics') return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        void handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDigit, handleBackspace, setupPhase]);

  async function handleEnableBiometrics() {
    setBusy(true);
    setError('');
    const res = await enableBiometricUnlock(uid, displayName);
    setBusy(false);
    if (res.ok) {
      notify('PIN and biometric unlock enabled.', 'sage');
      onUnlocked();
    } else {
      setError(res.error);
    }
  }

  function handleSkipAll() {
    markAppLockPrompted(uid);
    if (onSkipSetup) {
      onSkipSetup();
    } else {
      onUnlocked();
    }
  }

  const firstName = displayName.trim().split(/\s+/)[0] || 'there';

  return (
    <div className="h-[100dvh] w-full max-w-[100vw] overflow-y-auto overflow-x-hidden bg-obsidian text-ivory flex flex-col items-center justify-between px-5 py-6 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      {/* Top brand mark */}
      <div className="w-full max-w-sm flex items-center justify-center gap-2.5 shrink-0">
        <Emblem size={32} />
        <span className="font-serif text-lg text-gold-bright tracking-wide">
          Molecular Standard
        </span>
      </div>

      {/* Main lock card */}
      <div className="w-full max-w-sm flex flex-col items-center my-auto py-4 space-y-6">
        {setupPhase === 'biometrics' ? (
          <div className="w-full border border-line bg-panel rounded-2xl p-6 text-center space-y-5">
            <div className="w-16 h-16 mx-auto rounded-full bg-gold/12 border border-gold/40 flex items-center justify-center text-gold-bright">
              <Fingerprint className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h1 className="font-serif text-3xl text-gold-bright">Enable biometrics?</h1>
              <p className="text-sm text-stone leading-relaxed">
                Unlock instantly with Face ID, Touch ID, or your phone&apos;s fingerprint so you
                rarely need to type your PIN or sign in with Google again.
              </p>
            </div>
            {error && (
              <p className="text-xs text-terracotta bg-[#211614] border border-terracotta/40 rounded-lg px-3 py-2">
                {error}
              </p>
            )}
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={handleEnableBiometrics}
                className="w-full py-3 bg-gold text-obsidian text-sm font-semibold rounded-xl hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                <Fingerprint className="w-4 h-4" />
                <span>{busy ? 'Waiting for phone…' : 'Enable Face ID / Fingerprint'}</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  notify('Quick unlock PIN saved on this device.', 'sage');
                  onUnlocked();
                }}
                className="w-full py-2.5 text-sm text-stone hover:text-ivory transition-colors cursor-pointer"
              >
                Use PIN only for now
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="text-center space-y-2">
              <div className="w-12 h-12 mx-auto rounded-full bg-gold/12 border border-gold/35 flex items-center justify-center text-gold-bright mb-1">
                {mode === 'setup' ? <KeyRound className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
              </div>
              <h1 className="font-serif text-3xl sm:text-4xl text-gold-bright leading-tight">
                {mode === 'setup'
                  ? setupPhase === 'enter'
                    ? 'Create a quick PIN'
                    : 'Confirm your PIN'
                  : `Welcome back, ${firstName}`}
              </h1>
              <p className="text-xs sm:text-sm text-stone max-w-xs mx-auto leading-relaxed">
                {mode === 'setup'
                  ? setupPhase === 'enter'
                    ? 'Set a private PIN for this phone so you won’t have to keep signing in with Google.'
                    : 'Re-enter the same PIN to confirm it.'
                  : bioEnabled && bioSupported
                  ? 'Unlock with your biometrics or enter your PIN.'
                  : 'Enter your quick unlock PIN to view your households.'}
              </p>
            </div>

            {mode === 'setup' && setupPhase === 'enter' && (
              <div className="inline-flex items-center gap-1 p-1 bg-panel border border-line rounded-lg">
                {([4, 6] as const).map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => {
                      setPinLengthChoice(len);
                      setPin('');
                      setError('');
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                      pinLengthChoice === len
                        ? 'bg-gold text-obsidian'
                        : 'text-stone hover:text-ivory'
                    }`}
                  >
                    {len}-digit PIN
                  </button>
                ))}
              </div>
            )}

            {/* PIN Indicator Dots */}
            <div
              className="flex items-center justify-center gap-4 py-1"
              aria-label={`${pin.length} of ${maxDots} digits entered`}
            >
              {Array.from({ length: maxDots }).map((_, i) => {
                const filled = i < pin.length;
                return (
                  <span
                    key={i}
                    className={`w-3.5 h-3.5 rounded-full border-2 transition-all duration-150 ${
                      filled
                        ? 'bg-gold-bright border-gold-bright scale-110'
                        : 'bg-transparent border-line-strong'
                    }`}
                  />
                );
              })}
            </div>

            {/* Status / error text */}
            <div className="min-h-[20px] flex items-center justify-center text-center px-2">
              {lockoutSecs > 0 ? (
                <p className="text-xs font-mono text-terracotta">
                  Locked — try again in {lockoutSecs}s
                </p>
              ) : error ? (
                <p className="text-xs text-terracotta">{error}</p>
              ) : busy ? (
                <p className="text-xs text-gold">Verifying…</p>
              ) : (
                <p className="text-[11px] text-stone-dim inline-flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Protected with PBKDF2-SHA256 on this device</span>
                </p>
              )}
            </div>

            {/* Thumb-friendly Numeric Keypad */}
            <div className="w-full max-w-[280px] grid grid-cols-3 gap-3">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  disabled={busy || lockoutSecs > 0}
                  onClick={() => void handleDigit(digit)}
                  className="h-15 rounded-2xl bg-panel border border-line hover:bg-panel-hover active:scale-95 text-ivory font-mono text-2xl font-medium transition-all cursor-pointer disabled:opacity-40 select-none"
                >
                  {digit}
                </button>
              ))}

              {/* Bottom-left: Biometric button (when unlock & enabled) or empty */}
              {mode === 'unlock' && bioEnabled && bioSupported ? (
                <button
                  type="button"
                  disabled={busy || lockoutSecs > 0}
                  onClick={() => void handleBiometricUnlock()}
                  aria-label="Unlock with biometrics"
                  title="Unlock with Face ID or fingerprint"
                  className="h-15 rounded-2xl bg-gold/12 border border-gold/40 hover:bg-gold/20 active:scale-95 text-gold-bright flex items-center justify-center transition-all cursor-pointer disabled:opacity-40"
                >
                  <Fingerprint className="w-6 h-6" />
                </button>
              ) : (
                <div aria-hidden="true" />
              )}

              <button
                type="button"
                disabled={busy || lockoutSecs > 0}
                onClick={() => void handleDigit('0')}
                className="h-15 rounded-2xl bg-panel border border-line hover:bg-panel-hover active:scale-95 text-ivory font-mono text-2xl font-medium transition-all cursor-pointer disabled:opacity-40 select-none"
              >
                0
              </button>

              <button
                type="button"
                disabled={busy || lockoutSecs > 0 || pin.length === 0}
                onClick={handleBackspace}
                aria-label="Delete digit"
                className="h-15 rounded-2xl bg-panel/60 border border-line hover:bg-panel-hover active:scale-95 text-stone hover:text-ivory flex items-center justify-center transition-all cursor-pointer disabled:opacity-30"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>

            {canSubmitVariable && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void submitUnlockPin(pin)}
                className="px-6 py-2 bg-gold text-obsidian text-xs font-semibold rounded-lg cursor-pointer"
              >
                Unlock
              </button>
            )}
          </>
        )}
      </div>

      {/* Footer actions */}
      <div className="w-full max-w-sm flex items-center justify-center gap-6 shrink-0 pt-2">
        {mode === 'setup' && setupPhase !== 'biometrics' && onSkipSetup && (
          <button
            type="button"
            onClick={handleSkipAll}
            className="text-xs text-stone hover:text-ivory cursor-pointer transition-colors"
          >
            Skip for now
          </button>
        )}
        {mode === 'unlock' && (
          <button
            type="button"
            onClick={() => void onSignOutReset()}
            className="inline-flex items-center gap-1.5 text-xs text-stone hover:text-gold-bright cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Forgot PIN? Sign in with Google</span>
          </button>
        )}
      </div>
    </div>
  );
}
