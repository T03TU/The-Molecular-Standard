import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { ArrowRight, KeyRound, LogOut, Plus, ShieldCheck, Users } from 'lucide-react';
import { DEFAULT_TARGET_QRK } from '../lib/economy';
import { friendlyFirestoreMessage } from '../lib/firebase';
import { createHousehold, joinHouseholdByCode } from '../lib/householdService';
import { SCHEMA_LIMITS } from '../types';

interface AuthGateProps {
  user: User | null;
  authLoading: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onHouseholdReady: (householdId: string) => void;
  notify: (msg: string, tone?: 'gold' | 'error' | 'sage') => void;
}

export const APP_LOGO_SRC = '/assets/aistudio/Molecular_Standard_1be19399.png';

export function Emblem({ size = 220, className = '' }: { size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className={`flex items-center justify-center rounded-full border border-line-strong bg-panel text-gold-bright font-serif ${className}`}
        style={{ width: size, height: size, fontSize: Math.round(size * 0.42) }}
        aria-label="The Molecular Standard emblem"
      >
        ℏ
      </div>
    );
  }
  return (
    <img
      src={APP_LOGO_SRC}
      alt="The Molecular Standard logo"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover rounded-full select-none ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

export function AuthGate({
  user,
  authLoading,
  onSignIn,
  onSignOut,
  onHouseholdReady,
  notify,
}: AuthGateProps) {
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [householdName, setHouseholdName] = useState('');
  const [targetQrk, setTargetQrk] = useState(String(DEFAULT_TARGET_QRK));
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSignIn() {
    setBusy(true);
    setError('');
    try {
      await onSignIn();
    } catch (err) {
      setError(friendlyFirestoreMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setError('');
    try {
      const id = await createHousehold(
        user,
        householdName,
        Number(targetQrk) || DEFAULT_TARGET_QRK,
        displayName || user.displayName || undefined
      );
      notify('Household created. You are set up as Admin.', 'sage');
      onHouseholdReady(id);
    } catch (err) {
      setError(friendlyFirestoreMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setError('');
    try {
      const id = await joinHouseholdByCode(
        user,
        inviteCode,
        displayName || user.displayName || undefined
      );
      notify('Joined household as a Member.', 'sage');
      onHouseholdReady(id);
    } catch (err) {
      setError(friendlyFirestoreMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-screen bg-obsidian flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-4">
          <Emblem size={96} className="opacity-85" />
          <p className="text-sm text-stone">Loading household treasury…</p>
        </div>
      </div>
    );
  }

  // Unauthenticated landing & Google Sign-In
  if (!user) {
    return (
      <div className="min-h-[100dvh] w-full max-w-[100vw] overflow-x-hidden bg-obsidian text-ivory flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
        <header className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-4 sm:py-6 flex items-center justify-between gap-3 sm:gap-8 border-b border-line">
          <span className="font-serif text-base sm:text-xl font-semibold tracking-wide text-gold-bright whitespace-nowrap shrink-0 truncate">
            ℏ Molecular Standard
          </span>
          <button
            type="button"
            onClick={handleSignIn}
            disabled={busy}
            className="px-3.5 sm:px-5 py-2 sm:py-2.5 bg-gold text-obsidian text-xs sm:text-sm font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-12 lg:py-20 flex flex-col justify-center">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <div className="lg:col-span-7 space-y-7">
              <p className="text-xs font-medium tracking-[0.2em] uppercase text-gold">
                Household Currency &amp; Accountability
              </p>
              <h1 className="font-serif text-4xl sm:text-6xl lg:text-7xl font-medium text-gold-bright leading-[1.06] text-balance">
                Earn habits. Back every token with real dollars.
              </h1>
              <p className="text-base text-stone max-w-xl leading-relaxed">
                A private, cloud-synced reward economy for your home. Mandatory costs come out
                first; every remaining dollar backs the household token pool. Redeem for NZD
                cash-outs or custom perks, with role-based Admin approvals and a shared ledger.
              </p>

              {error && (
                <div className="border border-terracotta/40 bg-terracotta/10 text-terracotta text-sm px-4 py-3 rounded-lg max-w-md">
                  {error}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={busy}
                  className="inline-flex items-center gap-2.5 px-6 py-3 bg-gold text-obsidian text-sm font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <span>{busy ? 'Connecting…' : 'Continue with Google'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <span className="text-xs text-stone-dim">
                  Cloud synced · Admin &amp; Member roles · NZD backed
                </span>
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col items-center justify-center">
              <Emblem size={280} className="w-56 h-56 sm:w-72 sm:h-72 drop-shadow-[0_18px_40px_rgba(232,189,101,0.12)]" />
            </div>
          </div>

          <div className="mt-16 pt-10 border-t border-line grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="font-mono text-sm text-gold-bright tabular-nums mb-1">100 PLK = 1 QRK</p>
              <p className="text-sm text-stone leading-relaxed">
                Integer Planck accounting scales cleanly through Quarks, Nucleons, Atoms, and Molecules.
              </p>
            </div>
            <div>
              <p className="font-serif text-lg text-gold-bright mb-1">Fully backed pool</p>
              <p className="text-sm text-stone leading-relaxed">
                Income minus CAPEX and OPEX funds the reward pool. Combined claims can never exceed real cash.
              </p>
            </div>
            <div>
              <p className="font-serif text-lg text-gold-bright mb-1">Cash-outs &amp; rewards</p>
              <p className="text-sm text-stone leading-relaxed">
                Convert tokens to NZD at the live cycle rate or redeem custom household perks and experiences.
              </p>
            </div>
            <div>
              <p className="font-serif text-lg text-gold-bright mb-1">Admin governance</p>
              <p className="text-sm text-stone leading-relaxed">
                Admins verify proof of work, lock exchange rates on approval, close cycles, and manage roles.
              </p>
            </div>
          </div>
        </main>

        <footer className="w-full max-w-6xl mx-auto px-6 py-6 border-t border-line text-center text-xs text-stone-dim">
          The Molecular Standard · ℏ · Private household reward ledger; real funds stay in your own bank accounts.
        </footer>
      </div>
    );
  }

  // Signed in, needs to create or join a household
  return (
    <div className="min-h-[100dvh] w-full max-w-[100vw] overflow-x-hidden bg-obsidian text-ivory flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-4 border-b border-line">
        <span className="font-serif text-lg sm:text-xl font-semibold text-gold-bright whitespace-nowrap shrink-0 truncate">
          ℏ Molecular Standard
        </span>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 text-xs text-stone hover:text-ivory transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign out</span>
        </button>
      </header>

      <main className="flex-1 w-full max-w-2xl mx-auto px-6 py-12 flex flex-col justify-center">
        <div className="flex items-center gap-4 mb-6">
          <Emblem size={56} />
          <div>
            <p className="text-xs text-gold tracking-wider uppercase font-medium">Household Setup</p>
            <h1 className="font-serif text-3xl sm:text-4xl text-gold-bright">
              Welcome, {user.displayName?.split(' ')[0] || 'member'}
            </h1>
          </div>
        </div>

        <p className="text-sm text-stone mb-8 leading-relaxed">
          Start a new household as its Admin (you will get an invite code to share with family or
          housemates), or join an existing household as a Member.
        </p>

        <div className="flex items-center gap-1 p-1 bg-panel rounded-lg border border-line mb-6 w-fit">
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setError('');
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              mode === 'create' ? 'bg-gold text-obsidian' : 'text-stone hover:text-ivory'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Create household</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('join');
              setError('');
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              mode === 'join' ? 'bg-gold text-obsidian' : 'text-stone hover:text-ivory'
            }`}
          >
            <KeyRound className="w-4 h-4" />
            <span>Join with code</span>
          </button>
        </div>

        <div className="border border-line bg-panel rounded-xl p-6 sm:p-8">
          {error && (
            <div className="mb-5 border border-terracotta/40 bg-terracotta/10 text-terracotta text-sm px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          {mode === 'create' ? (
            <form onSubmit={handleCreate} className="space-y-5">
              <div>
                <label htmlFor="hhName" className="block text-xs text-stone mb-1.5">
                  Household name
                </label>
                <input
                  id="hhName"
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.HOUSEHOLD_NAME_MAX}
                  value={householdName}
                  onChange={(e) => setHouseholdName(e.target.value)}
                  placeholder="e.g. Home Treasury"
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory placeholder:text-stone-dim"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="adminName" className="block text-xs text-stone mb-1.5">
                    Your display name
                  </label>
                  <input
                    id="adminName"
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.DISPLAY_NAME_MAX}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Alex"
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory placeholder:text-stone-dim"
                  />
                </div>
                <div>
                  <label htmlFor="hhTarget" className="block text-xs text-stone mb-1.5">
                    Cycle target (QRK)
                  </label>
                  <input
                    id="hhTarget"
                    type="number"
                    min={100}
                    max={10000000}
                    step={100}
                    required
                    value={targetQrk}
                    onChange={(e) => setTargetQrk(e.target.value)}
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm font-mono tabular-nums text-ivory"
                  />
                </div>
              </div>

              <p className="text-xs text-stone-dim leading-relaxed">
                Starts with 8 default habits, 4 sample rewards, 5% cash-out fee, 2% transfer burn
                fee, and 50% unclaimed vault sweep. You can edit any of these later.
              </p>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-gold text-obsidian text-sm font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-60"
              >
                <Plus className="w-4 h-4" />
                <span>{busy ? 'Creating…' : 'Create household as Admin'}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleJoin} className="space-y-5">
              <div>
                <label htmlFor="invCode" className="block text-xs text-stone mb-1.5">
                  Household invite code
                </label>
                <input
                  id="invCode"
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.INVITE_CODE_MAX}
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder="e.g. A7K2M9PX"
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm font-mono tracking-widest uppercase text-gold-bright placeholder:text-stone-dim"
                />
              </div>

              <div>
                <label htmlFor="joinName" className="block text-xs text-stone mb-1.5">
                  Your display name
                </label>
                <input
                  id="joinName"
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.DISPLAY_NAME_MAX}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Jamie"
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory placeholder:text-stone-dim"
                />
              </div>

              <p className="text-xs text-stone-dim leading-relaxed">
                Ask your household Admin for the invite code from Settings. You will join as a
                Member and can start claiming tasks immediately.
              </p>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-gold text-obsidian text-sm font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-60"
              >
                <Users className="w-4 h-4" />
                <span>{busy ? 'Joining…' : 'Join household'}</span>
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
