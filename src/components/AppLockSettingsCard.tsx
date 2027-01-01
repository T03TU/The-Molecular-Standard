import { useEffect, useState, type FormEvent } from 'react';
import { Fingerprint, KeyRound, Lock, Trash2 } from 'lucide-react';
import {
  clearAppLock,
  disableBiometricUnlock,
  enableBiometricUnlock,
  getAppLockConfig,
  isBiometricsSupported,
  isValidPinFormat,
  setPinLock,
} from '../lib/appLock';

interface AppLockSettingsCardProps {
  uid: string;
  displayName: string;
  onLockNow: () => void;
  onLockConfigChanged: () => void;
  notify: (msg: string, tone?: 'gold' | 'error' | 'sage') => void;
}

export function AppLockSettingsCard({
  uid,
  displayName,
  onLockNow,
  onLockConfigChanged,
  notify,
}: AppLockSettingsCardProps) {
  const [cfg, setCfg] = useState(() => getAppLockConfig(uid));
  const [bioSupported, setBioSupported] = useState(false);
  const [editingPin, setEditingPin] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setCfg(getAppLockConfig(uid));
  }, [uid]);

  useEffect(() => {
    let active = true;
    void isBiometricsSupported().then((ok) => {
      if (active) setBioSupported(ok);
    });
    return () => {
      active = false;
    };
  }, []);

  function refresh() {
    setCfg(getAppLockConfig(uid));
    onLockConfigChanged();
  }

  async function handleSavePin(e: FormEvent) {
    e.preventDefault();
    if (!isValidPinFormat(newPin)) {
      notify('PIN must be 4 to 6 digits.', 'error');
      return;
    }
    if (newPin !== confirmPin) {
      notify('PINs did not match.', 'error');
      return;
    }
    setBusy(true);
    try {
      await setPinLock(uid, newPin);
      setNewPin('');
      setConfirmPin('');
      setEditingPin(false);
      refresh();
      notify('Quick unlock PIN saved on this device.', 'sage');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save PIN.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleBiometrics() {
    if (!cfg) {
      notify('Set a PIN first before enabling biometrics.', 'error');
      return;
    }
    if (cfg.biometricCredentialId) {
      disableBiometricUnlock(uid);
      refresh();
      notify('Biometric unlock disabled on this device.', 'gold');
      return;
    }
    setBusy(true);
    const res = await enableBiometricUnlock(uid, displayName);
    setBusy(false);
    if (res.ok) {
      refresh();
      notify('Biometric unlock enabled.', 'sage');
    } else {
      notify(res.error, 'error');
    }
  }

  function handleRemoveLock() {
    clearAppLock(uid);
    setEditingPin(false);
    refresh();
    notify('App lock removed on this device.', 'gold');
  }

  return (
    <div className="border-t border-line pt-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-gold flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5" />
          <span>App Lock &amp; Biometrics</span>
        </p>
        {cfg && (
          <button
            type="button"
            onClick={onLockNow}
            className="text-xs text-stone hover:text-gold-bright cursor-pointer"
          >
            Lock now
          </button>
        )}
      </div>

      <p className="text-xs text-stone leading-relaxed">
        {cfg
          ? `A ${cfg.pinLength}-digit PIN is active on this device so you can unlock without signing in via Google again.`
          : 'Set a quick PIN (and optional Face ID / fingerprint) to unlock this device without repeatedly signing in with Google.'}
      </p>

      {editingPin ? (
        <form onSubmit={handleSavePin} className="space-y-2.5 bg-obsidian border border-line rounded-lg p-3.5">
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="cfgNewPin" className="block text-[11px] text-stone mb-1">
                New PIN (4–6 digits)
              </label>
              <input
                id="cfgNewPin"
                type="password"
                inputMode="numeric"
                pattern="\d{4,6}"
                maxLength={6}
                required
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••"
                className="w-full bg-panel border border-line-strong rounded-md px-3 py-2 text-sm font-mono tracking-[0.25em] text-ivory"
              />
            </div>
            <div>
              <label htmlFor="cfgConfirmPin" className="block text-[11px] text-stone mb-1">
                Confirm PIN
              </label>
              <input
                id="cfgConfirmPin"
                type="password"
                inputMode="numeric"
                pattern="\d{4,6}"
                maxLength={6}
                required
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••"
                className="w-full bg-panel border border-line-strong rounded-md px-3 py-2 text-sm font-mono tracking-[0.25em] text-ivory"
              />
            </div>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={busy}
              className="px-3.5 py-1.5 bg-gold text-obsidian text-xs font-semibold rounded-md cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Saving…' : 'Save PIN'}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingPin(false);
                setNewPin('');
                setConfirmPin('');
              }}
              className="px-3 py-1.5 text-xs text-stone hover:text-ivory cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setEditingPin(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-line-strong text-ivory hover:bg-panel-hover cursor-pointer transition-colors"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{cfg ? 'Change PIN' : 'Set up PIN'}</span>
          </button>

          {cfg && bioSupported && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleToggleBiometrics()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border cursor-pointer transition-colors disabled:opacity-50 ${
                cfg.biometricCredentialId
                  ? 'border-gold bg-gold/12 text-gold-bright'
                  : 'border-line-strong text-stone hover:text-ivory hover:bg-panel-hover'
              }`}
            >
              <Fingerprint className="w-3.5 h-3.5" />
              <span>
                {cfg.biometricCredentialId ? 'Biometrics on' : 'Enable biometrics'}
              </span>
            </button>
          )}

          {cfg && (
            <button
              type="button"
              onClick={handleRemoveLock}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg text-terracotta hover:underline cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove lock</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
