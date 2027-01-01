import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  KeyRound,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { friendlyFirestoreMessage } from '../lib/firebase';
import { createHousehold, joinHouseholdByCode } from '../lib/householdService';
import { ROLE_LABELS } from '../lib/rbac';
import type { HouseholdSummary } from '../types';
import { SCHEMA_LIMITS } from '../types';
import { Emblem } from './AuthGate';
import { HouseholdIcon } from './HouseholdIcon';

interface HouseholdPickerProps {
  user: User;
  households: HouseholdSummary[];
  loading: boolean;
  lockConfigured: boolean;
  onRefresh: () => Promise<void>;
  onSelectHousehold: (householdId: string) => void;
  onLockApp: () => void;
  onSignOut: () => Promise<void>;
  notify: (msg: string, tone?: 'gold' | 'error' | 'sage') => void;
}

type ModalMode = null | 'create' | 'join';

export function HouseholdPicker({
  user,
  households,
  loading,
  lockConfigured,
  onRefresh,
  onSelectHousehold,
  onLockApp,
  onSignOut,
  notify,
}: HouseholdPickerProps) {
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [hhName, setHhName] = useState('');
  const [targetQrk, setTargetQrk] = useState('1000');
  const [inviteCode, setInviteCode] = useState('');
  const [displayName, setDisplayName] = useState(
    user.displayName || user.email?.split('@')[0] || ''
  );
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const firstName = (user.displayName || user.email?.split('@')[0] || 'Member').split(/\s+/)[0];

  async function handleRefresh() {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!hhName.trim()) return;
    setBusy(true);
    try {
      const id = await createHousehold(user, hhName, Number(targetQrk) || 1000, displayName);
      notify('Household created.', 'sage');
      setModalMode(null);
      setHhName('');
      onSelectHousehold(id);
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin(e: FormEvent) {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setBusy(true);
    try {
      const id = await joinHouseholdByCode(user, inviteCode, displayName);
      notify('Joined household.', 'sage');
      setModalMode(null);
      setInviteCode('');
      onSelectHousehold(id);
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="h-[100dvh] w-full max-w-[100vw] overflow-hidden flex flex-col bg-obsidian text-ivory">
      {/* Header */}
      <header className="shrink-0 border-b border-line bg-obsidian/95 backdrop-blur-sm pt-[env(safe-area-inset-top)] px-4 sm:px-8 h-auto min-h-[3.75rem] flex items-center justify-between gap-3 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <Emblem size={32} className="shrink-0" />
          <div className="min-w-0">
            <p className="font-serif text-lg sm:text-xl text-gold-bright leading-tight truncate">
              Molecular Standard
            </p>
            <p className="text-[11px] text-stone-dim truncate hidden sm:block">
              Select a household workspace
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {lockConfigured && (
            <button
              type="button"
              onClick={onLockApp}
              title="Lock app"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-stone hover:text-gold-bright border border-line rounded-lg hover:bg-panel transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lock</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-stone hover:text-ivory border border-line rounded-lg hover:bg-panel transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign out</span>
          </button>
        </div>
      </header>

      {/* Scrollable body */}
      <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <div className="w-full max-w-3xl mx-auto px-4 sm:px-8 py-6 sm:py-10 space-y-6">
          <div className="flex items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium tracking-[0.18em] uppercase text-gold">
                Welcome, {firstName}
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl text-gold-bright leading-tight">
                Your households
              </h1>
              <p className="text-sm text-stone">
                Choose a household to open, join with an invite code, or create a new one.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing || loading}
              aria-label="Refresh households"
              title="Refresh households"
              className="p-2.5 rounded-lg border border-line bg-panel text-stone hover:text-gold-bright hover:bg-panel-hover cursor-pointer disabled:opacity-40 shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Household Cards */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[0, 1].map((i) => (
                <div
                  key={i}
                  className="h-28 rounded-2xl bg-panel border border-line animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {households.map(({ household, member }) => {
                const isOwner = household.ownerId === user.uid;
                const isAdmin = member.role === 'admin';
                return (
                  <button
                    key={household.id}
                    type="button"
                    onClick={() => onSelectHousehold(household.id)}
                    className="group text-left p-5 rounded-2xl bg-panel border border-line hover:border-gold/55 hover:bg-panel-hover transition-all cursor-pointer flex items-center gap-4"
                  >
                    <HouseholdIcon household={household} size={48} className="shrink-0" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="font-serif text-2xl text-gold-bright truncate leading-tight">
                        {household.name}
                      </p>
                      <div className="flex items-center gap-2 text-xs">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            isAdmin ? 'text-gold font-medium' : 'text-stone-dim'
                          }`}
                        >
                          {isAdmin ? (
                            <Shield className="w-3 h-3" />
                          ) : (
                            <Users className="w-3 h-3" />
                          )}
                          {ROLE_LABELS[member.role]}
                        </span>
                        {isOwner && <span className="text-stone-dim">· Owner</span>}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-stone-dim group-hover:text-gold-bright group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                );
              })}

              {/* Primary CTA: Create a new Household */}
              <button
                type="button"
                onClick={() => setModalMode('create')}
                className="group text-left p-5 rounded-2xl bg-gold/8 border border-dashed border-gold/45 hover:bg-gold/14 hover:border-gold transition-all cursor-pointer flex items-center gap-4 min-h-[104px]"
              >
                <div className="w-12 h-12 rounded-full bg-gold/18 border border-gold/40 flex items-center justify-center text-gold-bright shrink-0">
                  <Plus className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-serif text-2xl text-gold-bright leading-tight">
                    Create a new Household
                  </p>
                  <p className="text-xs text-stone mt-0.5">
                    Start a fresh ledger, tasks &amp; reward pool
                  </p>
                </div>
              </button>

              {/* Secondary CTA: Join with invite code */}
              <button
                type="button"
                onClick={() => setModalMode('join')}
                className="group text-left p-5 rounded-2xl bg-panel/60 border border-dashed border-line-strong hover:bg-panel-hover hover:border-gold/40 transition-all cursor-pointer flex items-center gap-4 min-h-[104px]"
              >
                <div className="w-12 h-12 rounded-full bg-panel border border-line-strong flex items-center justify-center text-stone group-hover:text-gold-bright shrink-0 transition-colors">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-serif text-2xl text-ivory leading-tight">
                    Join with invite code
                  </p>
                  <p className="text-xs text-stone mt-0.5">
                    Enter a code shared by a household Admin
                  </p>
                </div>
              </button>
            </div>
          )}

          {!loading && households.length === 0 && (
            <p className="text-xs text-stone-dim text-center pt-2">
              You are not part of any household yet. Create one above or enter an invite code to
              get started.
            </p>
          )}
        </div>
      </main>

      {/* Modal: Create or Join Household */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="hh-modal-title"
            className="w-full sm:max-w-md bg-panel border border-line rounded-t-2xl sm:rounded-2xl p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:pb-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="hh-modal-title" className="font-serif text-3xl text-gold-bright leading-tight">
                  {modalMode === 'create' ? 'Create a new Household' : 'Join a Household'}
                </h2>
                <p className="text-xs text-stone mt-1">
                  {modalMode === 'create'
                    ? 'You will be the Owner and Admin of this household.'
                    : 'Enter the 6–12 character code from a household Admin.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                aria-label="Close"
                className="p-1.5 text-stone hover:text-ivory cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalMode === 'create' ? (
              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label htmlFor="pickerHhName" className="block text-xs text-stone mb-1.5">
                    Household name
                  </label>
                  <input
                    id="pickerHhName"
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.HOUSEHOLD_NAME_MAX}
                    value={hhName}
                    onChange={(e) => setHhName(e.target.value)}
                    placeholder="e.g. Auckland Home"
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory placeholder:text-stone-dim"
                  />
                </div>
                <div>
                  <label htmlFor="pickerDisplayName" className="block text-xs text-stone mb-1.5">
                    Your display name
                  </label>
                  <input
                    id="pickerDisplayName"
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.DISPLAY_NAME_MAX}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory"
                  />
                </div>
                <div>
                  <label htmlFor="pickerTarget" className="block text-xs text-stone mb-1.5">
                    Fortnightly cycle target (QRK)
                  </label>
                  <input
                    id="pickerTarget"
                    type="number"
                    required
                    min={100}
                    max={10000000}
                    value={targetQrk}
                    onChange={(e) => setTargetQrk(e.target.value)}
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm font-mono tabular-nums text-ivory"
                  />
                </div>
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalMode(null)}
                    className="flex-1 py-2.5 border border-line rounded-lg text-xs text-stone hover:text-ivory cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 py-2.5 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'Creating…' : 'Create household'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleJoin} className="space-y-4">
                <div>
                  <label htmlFor="pickerInvite" className="block text-xs text-stone mb-1.5">
                    Invite code
                  </label>
                  <input
                    id="pickerInvite"
                    type="text"
                    required
                    minLength={SCHEMA_LIMITS.INVITE_CODE_MIN}
                    maxLength={SCHEMA_LIMITS.INVITE_CODE_MAX}
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder="e.g. A7K9M2QX"
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm font-mono tracking-[0.2em] uppercase text-gold-bright placeholder:tracking-normal placeholder:text-stone-dim"
                  />
                </div>
                <div>
                  <label htmlFor="pickerJoinName" className="block text-xs text-stone mb-1.5">
                    Your display name
                  </label>
                  <input
                    id="pickerJoinName"
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.DISPLAY_NAME_MAX}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory"
                  />
                </div>
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalMode(null)}
                    className="flex-1 py-2.5 border border-line rounded-lg text-xs text-stone hover:text-ivory cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 py-2.5 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {busy ? 'Joining…' : 'Join household'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
