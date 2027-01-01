/**
 * Cryptographic helpers built on the standard Web Crypto API (no third-party dependencies).
 * - CSPRNG IDs and invite codes (`crypto.getRandomValues`)
 * - AES-256-GCM authenticated encryption with PBKDF2-SHA256 key derivation
 * - SHA-256 digests for non-plaintext local preference keys
 * - Safe URL validation (blocks `javascript:`, `data:`, `vbscript:`)
 * - Display email masking for shoulder-surf protection
 */

export interface EncryptedEnvelope {
  v: 1;
  alg: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iter: number;
  salt: string; // base64
  iv: string; // base64
  ct: string; // base64
}

const PBKDF2_ITERATIONS = 210_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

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

function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Secure encryption is not available in this browser context (HTTPS required).');
  }
  return subtle;
}

/** Generate cryptographically secure random characters from an explicit alphabet. */
export function secureRandomString(length: number, alphabet: string): string {
  const bytes = new Uint8Array(length);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Cryptographic random number generator is unavailable.');
  }
  const maxUnbiased = Math.floor(256 / alphabet.length) * alphabet.length;
  let out = '';
  let idx = 0;
  while (out.length < length) {
    if (idx >= bytes.length) {
      globalThis.crypto.getRandomValues(bytes);
      idx = 0;
    }
    const b = bytes[idx++];
    if (b < maxUnbiased) {
      out += alphabet[b % alphabet.length];
    }
  }
  return out;
}

/** Deterministic non-PII short hex hash (synchronous FNV-1a double-hash for localStorage keys). */
export function hashLocalKey(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/** SHA-256 hex digest using Web Crypto. */
export async function sha256Hex(value: string): Promise<string> {
  const subtle = getSubtleCrypto();
  const enc = new TextEncoder();
  const buf = await subtle.digest('SHA-256', enc.encode(value));
  const bytes = new Uint8Array(buf);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

async function deriveAesGcmKey(
  passphrase: string,
  salt: Uint8Array,
  iterations = PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const enc = new TextEncoder();
  const keyMaterial = await subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

/** Encrypt arbitrary UTF-8 string with AES-256-GCM + PBKDF2-SHA256 (fresh salt & IV per call). */
export async function encryptWithPassphrase(
  plaintext: string,
  passphrase: string
): Promise<EncryptedEnvelope> {
  if (passphrase.length < 8) {
    throw new Error('Passphrase must be at least 8 characters long.');
  }
  const subtle = getSubtleCrypto();
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveAesGcmKey(passphrase, salt, PBKDF2_ITERATIONS);
  const enc = new TextEncoder();
  const cipherBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    enc.encode(plaintext)
  );
  return {
    v: 1,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iter: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipherBuf)),
  };
}

/** Decrypt an AES-256-GCM envelope produced by `encryptWithPassphrase`. */
export async function decryptWithPassphrase(
  envelope: EncryptedEnvelope,
  passphrase: string
): Promise<string> {
  if (!envelope || envelope.v !== 1 || envelope.alg !== 'AES-256-GCM' || !envelope.ct) {
    throw new Error('Invalid or unsupported encrypted backup format.');
  }
  const subtle = getSubtleCrypto();
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ct = base64ToBytes(envelope.ct);
  const iter = Number(envelope.iter) >= 100_000 ? Number(envelope.iter) : PBKDF2_ITERATIONS;
  const key = await deriveAesGcmKey(passphrase, salt, iter);
  try {
    const plainBuf = await subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ct as BufferSource
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    throw new Error('Incorrect passphrase or the encrypted file has been modified.');
  }
}

/** Validate external URLs to prevent javascript:, data:, or vbscript: XSS links. */
export function sanitizeSafeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

/** Mask an email address for UI privacy (e.g. `to***@gmail.com`). */
export function maskEmail(email: string | null | undefined): string {
  if (!email) return 'Hidden';
  const parts = email.split('@');
  if (parts.length !== 2) return '••••••';
  const [local, domain] = parts;
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}••••@${domain}`;
}
