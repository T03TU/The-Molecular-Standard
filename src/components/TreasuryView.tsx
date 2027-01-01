import { useState, type FormEvent } from 'react';
import { formatNzd } from '../lib/economy';
import { CurrencyValue } from './CurrencyValue';
import { DualCurrencyInput } from './DualCurrencyInput';
import { friendlyFirestoreMessage } from '../lib/firebase';
import {
  submitCycleClose,
  submitPaydayDeposit,
  submitVaultWithdrawal,
} from '../lib/householdService';
import { hasPermission } from '../lib/rbac';
import type { DerivedEconomy, Household, HouseholdMember } from '../types';
import { SCHEMA_LIMITS } from '../types';

interface TreasuryViewProps {
  household: Household;
  currentMember: HouseholdMember;
  economy: DerivedEconomy;
  notify: (msg: string, tone?: 'gold' | 'error' | 'sage') => void;
}

export function TreasuryView({
  household,
  currentMember,
  economy,
  notify,
}: TreasuryViewProps) {
  const [incTotal, setIncTotal] = useState('');
  const [capex, setCapex] = useState('');
  const [opex, setOpex] = useState('');
  const [depNote, setDepNote] = useState('');
  const [depBusy, setDepBusy] = useState(false);

  const [closeNote, setCloseNote] = useState('');
  const [closeBusy, setCloseBusy] = useState(false);

  const [vaultAmt, setVaultAmt] = useState('');
  const [vaultWhy, setVaultWhy] = useState('');
  const [vaultBusy, setVaultBusy] = useState(false);

  const incCents = Math.round((Number(incTotal) || 0) * 100);
  const capexCents = Math.round((Number(capex) || 0) * 100);
  const opexCents = Math.round((Number(opex) || 0) * 100);
  const leftCents = incCents - capexCents - opexCents;

  if (!hasPermission(currentMember, 'treasury:manage')) {
    return (
      <div className="border border-line bg-panel rounded-xl p-8 text-center">
        <h1 className="font-serif text-3xl text-gold-bright mb-2">Admin Access Only</h1>
        <p className="text-sm text-stone">
          Treasury operations—pay days, cycle closes, and vault withdrawals—are restricted to household Admins.
        </p>
      </div>
    );
  }

  async function handleDeposit(e: FormEvent) {
    e.preventDefault();
    if (leftCents < 0) {
      notify('Costs exceed income, so nothing can be added to the pool.', 'error');
      return;
    }
    setDepBusy(true);
    try {
      await submitPaydayDeposit(
        household.id,
        currentMember,
        incCents,
        capexCents,
        opexCents,
        depNote || 'Pay day deposit',
        true
      );
      notify(`Added ${formatNzd(leftCents)} to the reward pool.`, 'sage');
      setIncTotal('');
      setCapex('');
      setOpex('');
      setDepNote('');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setDepBusy(false);
    }
  }

  async function handleCloseCycle(e: FormEvent) {
    e.preventDefault();
    setCloseBusy(true);
    try {
      await submitCycleClose(
        household.id,
        currentMember,
        economy.sweepableCents,
        closeNote || 'End of pay cycle sweep to savings vault',
        true
      );
      notify(
        `Cycle closed. Moved ${formatNzd(economy.sweepableCents)} into the savings vault.`,
        'sage'
      );
      setCloseNote('');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setCloseBusy(false);
    }
  }

  async function handleVaultWithdraw(e: FormEvent) {
    e.preventDefault();
    const cents = Math.round((Number(vaultAmt) || 0) * 100);
    if (cents <= 0 || cents > economy.vaultCents - economy.pendingVaultCents) {
      notify('The savings vault does not hold that much available NZD.', 'error');
      return;
    }
    setVaultBusy(true);
    try {
      await submitVaultWithdrawal(household.id, currentMember, cents, vaultWhy, true);
      notify(`Withdrew ${formatNzd(cents)} from the savings vault.`, 'gold');
      setVaultAmt('');
      setVaultWhy('');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setVaultBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-medium tracking-[0.18em] uppercase text-gold mb-1">
          Admin Treasury
        </p>
        <h1 className="font-serif text-4xl text-gold-bright">Pay Days, Cycles &amp; Vault</h1>
        <p className="text-sm text-stone mt-1">
          Keep real bank balances aligned with the reward pool and locked savings vault.
        </p>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="border border-line bg-panel rounded-xl p-5">
          <p className="text-xs text-stone mb-1">Reward pool</p>
          <p className="font-serif text-3xl text-gold-bright tabular-nums">
            <CurrencyValue cents={economy.poolCents} />
          </p>
        </div>
        <div className="border border-line bg-panel rounded-xl p-5">
          <p className="text-xs text-stone mb-1">Savings vault</p>
          <p className="font-serif text-3xl text-gold-bright tabular-nums">
            <CurrencyValue cents={economy.vaultCents} />
          </p>
        </div>
        <div className="border border-line bg-panel rounded-xl p-5">
          <p className="text-xs text-stone mb-1">Sweepable on close ({household.sweep}%)</p>
          <p className="font-serif text-3xl text-gold-bright tabular-nums">
            <CurrencyValue cents={economy.sweepableCents} />
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Pay Day Deposit */}
        <form
          onSubmit={handleDeposit}
          className="border border-line bg-panel rounded-xl p-6 space-y-4"
        >
          <div>
            <h2 className="font-serif text-2xl text-gold-bright mb-1">Record pay day</h2>
            <p className="text-sm text-stone">
              Combined household income minus mandatory CAPEX and OPEX funds the reward pool.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <DualCurrencyInput
              id="incTotal"
              label="Income"
              canonicalUnit="nzd"
              min={0}
              step={0.01}
              required
              compact
              value={incTotal}
              onChange={setIncTotal}
              placeholder="5000"
            />
            <DualCurrencyInput
              id="capex"
              label="CAPEX"
              canonicalUnit="nzd"
              min={0}
              step={0.01}
              required
              compact
              value={capex}
              onChange={setCapex}
              placeholder="800"
            />
            <DualCurrencyInput
              id="opex"
              label="OPEX"
              canonicalUnit="nzd"
              min={0}
              step={0.01}
              required
              compact
              value={opex}
              onChange={setOpex}
              placeholder="3600"
            />
          </div>

          <div>
            <label htmlFor="depNote" className="block text-xs text-stone mb-1">
              Note (optional)
            </label>
            <input
              id="depNote"
              type="text"
              maxLength={SCHEMA_LIMITS.NOTE_MAX}
              value={depNote}
              onChange={(e) => setDepNote(e.target.value)}
              placeholder="e.g. Fortnightly pay cycle"
              className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2 text-sm text-ivory placeholder:text-stone-dim"
            />
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-line">
            <span
              className={`font-mono text-sm tabular-nums ${
                leftCents < 0 ? 'text-terracotta' : 'text-gold-bright'
              }`}
            >
              Left over for pool: <CurrencyValue cents={leftCents} />
            </span>
            <button
              type="submit"
              disabled={depBusy || leftCents < 0}
              className="px-5 py-2.5 bg-gold text-obsidian text-sm font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50"
            >
              {depBusy ? 'Recording…' : 'Record deposit'}
            </button>
          </div>
        </form>

        <div className="space-y-6">
          {/* Close Cycle */}
          <form
            onSubmit={handleCloseCycle}
            className="border border-line bg-panel rounded-xl p-6 space-y-4"
          >
            <div>
              <h2 className="font-serif text-2xl text-gold-bright mb-1">Close pay cycle</h2>
              <p className="text-sm text-stone leading-relaxed">
                Moves {household.sweep}% of the unclaimed pool (currently{' '}
                <span className="font-mono text-gold-bright tabular-nums">
                  <CurrencyValue cents={economy.sweepableCents} />
                </span>
                ) to the savings vault and resets the cycle redeemed counter. Wallet tokens and the
                dollars backing them carry over safely.
              </p>
            </div>
            <input
              type="text"
              maxLength={SCHEMA_LIMITS.NOTE_MAX}
              value={closeNote}
              onChange={(e) => setCloseNote(e.target.value)}
              placeholder="Optional note (e.g. End of March cycle)"
              className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2 text-sm text-ivory placeholder:text-stone-dim"
            />
            <button
              type="submit"
              disabled={closeBusy}
              className="px-5 py-2.5 bg-panel-elevated border border-line-strong text-gold-bright text-sm font-medium rounded-lg hover:bg-gold hover:text-obsidian transition-colors cursor-pointer disabled:opacity-50"
            >
              {closeBusy ? 'Closing cycle…' : 'Close cycle & sweep vault'}
            </button>
          </form>

          {/* Vault Withdrawal */}
          <form
            onSubmit={handleVaultWithdraw}
            className="border border-line bg-panel rounded-xl p-6 space-y-4"
          >
            <div>
              <h2 className="font-serif text-2xl text-gold-bright mb-1">Withdraw from vault</h2>
              <p className="text-sm text-stone">
                Record a purposeful withdrawal from locked household savings.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
              <div className="sm:col-span-1">
                <DualCurrencyInput
                  id="vAmt"
                  label="Amount"
                  canonicalUnit="nzd"
                  min={0.01}
                  step={0.01}
                  required
                  compact
                  value={vaultAmt}
                  onChange={setVaultAmt}
                  placeholder="100"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="vWhy" className="block text-xs text-stone mb-1">
                  Purpose
                </label>
                <input
                  id="vWhy"
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.NOTE_MAX}
                  value={vaultWhy}
                  onChange={(e) => setVaultWhy(e.target.value)}
                  placeholder="e.g. Emergency car repair or holiday fund"
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm text-ivory placeholder:text-stone-dim"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={vaultBusy || economy.vaultCents <= 0}
              className="px-5 py-2.5 border border-line-strong text-gold-bright text-sm font-medium rounded-lg hover:bg-panel-elevated transition-colors cursor-pointer disabled:opacity-50"
            >
              {vaultBusy ? 'Recording…' : 'Record withdrawal'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
