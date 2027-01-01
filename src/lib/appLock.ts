/**
 * Device-local quick unlock using:
 * 1. Custom PIN (4–6 digits) hashed with PBKDF2-SHA256 (210,000 iterations + random 16-byte salt)
 *    — never stored in plaintext, verified using constant-time byte comparison, with 5-attempt lockout.
 * 2. Phone Biometrics (WebAuthn platform authenticator: Face ID / Touch ID / Android Biometrics).
 *    — stores only the public credentialId locally; user verification happens inside the device enclave.
 */
import { hashLocalKey } from './crypto';

export interface AppLockConfig {
  v: 1;
  salt: string; // base64
  hash: string; // base64 (PBKDF2-SHA256 derived 32 bytes)
  iter: number;
  pinLength: number;
  createdAt: number;
  biometricCredentialId?: string; // base64url
  biometricEnabledAt?: number;
  failedAttempts: number;
  lockedUntil: number; // epoch ms
}

const PBKDF2_ITERATIONS = 210_000;
const SALT_BYTES = 16;
const DERIVED_BITS = 256;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;
export const AUTO_LOCK_HIDDEN_MS = 60_000;

function lockStorageKey(uid: string): string {
  return `ms_applock_v1_${hashLocalKey(uid)}`;
}

function promptStorageKey(uid: string): string {
  return `ms_applock_prompted_v1_${hashLocalKey(uid)}`;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return base64ToBytes(padded + '='.repeat(padLen));
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Secure PIN encryption requires HTTPS in this browser.');
  }
  return subtle;
}

async function derivePinHash(
  pin: string,
  salt: Uint8Array,
  iterations = PBKDF2_ITERATIONS
): Promise<Uint8Array> {
  const subtle = getSubtleCrypto();
  const enc = new TextEncoder();
  const keyMaterial = await subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    DERIVED_BITS
  );
  return new Uint8Array(bits);
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export function getAppLockConfig(uid: string): AppLockConfig | null {
  try {
    const raw = localStorage.getItem(lockStorageKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppLockConfig>;
    if (
      parsed.v !== 1 ||
      typeof parsed.salt !== 'string' ||
      typeof parsed.hash !== 'string' ||
      typeof parsed.iter !== 'number'
    ) {
      return null;
    }
    return {
      v: 1,
      salt: parsed.salt,
      hash: parsed.hash,
      iter: parsed.iter,
      pinLength: typeof parsed.pinLength === 'number' ? parsed.pinLength : 4,
      createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
      biometricCredentialId:
        typeof parsed.biometricCredentialId === 'string' && parsed.biometricCredentialId
          ? parsed.biometricCredentialId
          : undefined,
      biometricEnabledAt:
        typeof parsed.biometricEnabledAt === 'number' ? parsed.biometricEnabledAt : undefined,
      failedAttempts: typeof parsed.failedAttempts === 'number' ? parsed.failedAttempts : 0,
      lockedUntil: typeof parsed.lockedUntil === 'number' ? parsed.lockedUntil : 0,
    };
  } catch {
    return null;
  }
}

function saveAppLockConfig(uid: string, cfg: AppLockConfig): void {
  localStorage.setItem(lockStorageKey(uid), JSON.stringify(cfg));
}

export function hasPromptedAppLock(uid: string): boolean {
  try {
    return localStorage.getItem(promptStorageKey(uid)) === '1';
  } catch {
    return false;
  }
}

export function markAppLockPrompted(uid: string): void {
  try {
    localStorage.setItem(promptStorageKey(uid), '1');
  } catch {
    // Ignore storage quota errors
  }
}

export function getLockoutRemainingSeconds(uid: string): number {
  const cfg = getAppLockConfig(uid);
  if (!cfg || !cfg.lockedUntil) return 0;
  const remaining = Math.ceil((cfg.lockedUntil - Date.now()) / 1000);
  return remaining > 0 ? remaining : 0;
}

export async function setPinLock(uid: string, pin: string): Promise<AppLockConfig> {
  if (!isValidPinFormat(pin)) {
    throw new Error('PIN must be 4 to 6 digits.');
  }
  const existing = getAppLockConfig(uid);
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const derived = await derivePinHash(pin, salt, PBKDF2_ITERATIONS);

  const cfg: AppLockConfig = {
    v: 1,
    salt: bytesToBase64(salt),
    hash: bytesToBase64(derived),
    iter: PBKDF2_ITERATIONS,
    pinLength: pin.length,
    createdAt: Date.now(),
    biometricCredentialId: existing?.biometricCredentialId,
    biometricEnabledAt: existing?.biometricEnabledAt,
    failedAttempts: 0,
    lockedUntil: 0,
  };
  saveAppLockConfig(uid, cfg);
  markAppLockPrompted(uid);
  return cfg;
}

export async function verifyPinLock(
  uid: string,
  pin: string
): Promise<
  | { ok: true }
  | { ok: false; lockedOutSeconds: number; attemptsRemaining: number; error: string }
> {
  const cfg = getAppLockConfig(uid);
  if (!cfg) {
    return {
      ok: false,
      lockedOutSeconds: 0,
      attemptsRemaining: 0,
      error: 'No PIN is configured on this device.',
    };
  }

  const now = Date.now();
  if (cfg.lockedUntil > now) {
    const secs = Math.ceil((cfg.lockedUntil - now) / 1000);
    return {
      ok: false,
      lockedOutSeconds: secs,
      attemptsRemaining: 0,
      error: `Too many wrong attempts. Try again in ${secs}s.`,
    };
  }

  if (!isValidPinFormat(pin)) {
    return {
      ok: false,
      lockedOutSeconds: 0,
      attemptsRemaining: Math.max(0, MAX_FAILED_ATTEMPTS - cfg.failedAttempts),
      error: 'Enter your 4 to 6 digit PIN.',
    };
  }

  const salt = base64ToBytes(cfg.salt);
  const expected = base64ToBytes(cfg.hash);
  const actual = await derivePinHash(pin, salt, cfg.iter);

  if (constantTimeEqual(expected, actual)) {
    saveAppLockConfig(uid, { ...cfg, failedAttempts: 0, lockedUntil: 0 });
    return { ok: true };
  }

  const nextAttempts = cfg.failedAttempts + 1;
  if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
    const lockedUntil = now + LOCKOUT_MS;
    saveAppLockConfig(uid, { ...cfg, failedAttempts: 0, lockedUntil });
    return {
      ok: false,
      lockedOutSeconds: Math.ceil(LOCKOUT_MS / 1000),
      attemptsRemaining: 0,
      error: `Too many wrong attempts. Locked for ${Math.ceil(LOCKOUT_MS / 1000)}s.`,
    };
  }

  saveAppLockConfig(uid, { ...cfg, failedAttempts: nextAttempts, lockedUntil: 0 });
  const remaining = MAX_FAILED_ATTEMPTS - nextAttempts;
  return {
    ok: false,
    lockedOutSeconds: 0,
    attemptsRemaining: remaining,
    error: `Incorrect PIN. ${remaining} ${remaining === 1 ? 'attempt' : 'attempts'} left.`,
  };
}

export async function isBiometricsSupported(): Promise<boolean> {
  if (typeof window === 'undefined' || !window.isSecureContext) return false;
  if (!('PublicKeyCredential' in window) || !navigator.credentials) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function enableBiometricUnlock(
  uid: string,
  displayName: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const cfg = getAppLockConfig(uid);
  if (!cfg) {
    return { ok: false, error: 'Set a backup PIN before enabling biometrics.' };
  }
  const supported = await isBiometricsSupported();
  if (!supported) {
    return {
      ok: false,
      error: 'Biometric unlock is not available on this device or browser.',
    };
  }

  try {
    const challenge = globalThis.crypto.getRandomValues(new Uint8Array(32));
    const userHandle = new TextEncoder().encode(hashLocalKey(uid));

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge: challenge as BufferSource,
        rp: {
          name: 'The Molecular Standard',
        },
        user: {
          id: userHandle as BufferSource,
          name: displayName.slice(0, 64) || 'Household Member',
          displayName: displayName.slice(0, 64) || 'Household Member',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60_000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!credential) {
      return { ok: false, error: 'Biometric setup was cancelled.' };
    }

    const credId = bytesToBase64Url(new Uint8Array(credential.rawId));
    saveAppLockConfig(uid, {
      ...cfg,
      biometricCredentialId: credId,
      biometricEnabledAt: Date.now(),
    });
    return { ok: true };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'NotAllowedError') {
      return { ok: false, error: 'Biometric prompt was cancelled or blocked in this window.' };
    }
    if (err instanceof DOMException && err.name === 'SecurityError') {
      return {
        ok: false,
        error: 'Open the installed app directly (outside a preview frame) to enable biometrics.',
      };
    }
    return { ok: false, error: 'Could not enable biometrics on this device. Use your PIN instead.' };
  }
}

export async function verifyBiometricUnlock(
  uid: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const cfg = getAppLockConfig(uid);
  if (!cfg?.biometricCredentialId) {
    return { ok: false, error: 'Biometrics are not enabled on this device.' };
  }
  const supported = await isBiometricsSupported();
  if (!supported) {
    return { ok: false, error: 'Biometrics unavailable. Please enter your PIN.' };
  }

  try {
    const challenge = globalThis.crypto.getRandomValues(new Uint8Array(32));
    const allowId = base64UrlToBytes(cfg.biometricCredentialId);
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge: challenge as BufferSource,
        allowCredentials: [
          {
            type: 'public-key',
            id: allowId as BufferSource,
            transports: ['internal'],
          },
        ],
        userVerification: 'required',
        timeout: 60_000,
      },
    });
    if (!assertion) {
      return { ok: false, error: 'Biometric verification cancelled.' };
    }
    saveAppLockConfig(uid, { ...cfg, failedAttempts: 0, lockedUntil: 0 });
    return { ok: true };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'NotAllowedError') {
      return { ok: false, error: 'Biometric check cancelled. Enter your PIN to unlock.' };
    }
    return { ok: false, error: 'Could not verify biometrics. Enter your PIN to unlock.' };
  }
}

export function disableBiometricUnlock(uid: string): void {
  const cfg = getAppLockConfig(uid);
  if (!cfg) return;
  saveAppLockConfig(uid, {
    ...cfg,
    biometricCredentialId: undefined,
    biometricEnabledAt: undefined,
  });
}

export function clearAppLock(uid: string): void {
  try {
    localStorage.removeItem(lockStorageKey(uid));
  } catch {
    // Ignore storage errors
  }
}
