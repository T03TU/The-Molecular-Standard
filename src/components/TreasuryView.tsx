import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Calendar, Check, Clock, PlusCircle, RotateCcw, X } from 'lucide-react';
import {
  PAYDAY_FREQUENCY_OPTIONS,
  deriveCurrentCycle,
  formatNzd,
  formatPaydayFrequency,
  formatShortDate,
  getPaydayOption,
  todayDateStr,
} from '../lib/economy';
import { CurrencyValue } from './CurrencyValue';
import { DualCurrencyInput } from './DualCurrencyInput';
import { friendlyFirestoreMessage } from '../lib/firebase';
import {
  approvePoolReset,
  cancelPoolReset,
  declinePoolReset,
  proposePoolReset,
  submitAdhocIncome,
  submitCycleClose,
  submitPaydayDeposit,
  submitVaultWithdrawal,
  updatePaydayFrequency,
} from '../lib/householdService';
import { canCancelPoolReset, canVoteOnPoolReset, hasPermission } from '../lib/rbac';
import type {
  DerivedEconomy,
  Household,
  HouseholdMember,
  LedgerTransaction,
  PaydayFrequency,
  PoolResetProposal,
} from '../types';
import { SCHEMA_LIMITS } from '../types';

interface TreasuryViewProps {
  household: Household;
  currentMember: HouseholdMember;
  members: HouseholdMember[];
  economy: DerivedEconomy;
  transactions: LedgerTransaction[];
  poolResets: PoolResetProposal[];
  notify: (msg: string, tone?: 'gold' | 'error' | 'sage') => void;
}

export function TreasuryView({
  household,
  currentMember,
  members,
  economy,
  transactions,
  poolResets,
  notify,
}: TreasuryViewProps) {
  const today = todayDateStr();
  const hasFrequency = Boolean(household.paydayFrequency);
  const activeOption = getPaydayOption(household.paydayFrequency);

  const cycle = useMemo(
    () => deriveCurrentCycle(household, transactions),
    [household, transactions]
  );

  // Payday frequency admission state
  const [selectedFreq, setSelectedFreq] = useState<PaydayFrequency | ''>(
    household.paydayFrequency ?? ''
  );
  const [freqBusy, setFreqBusy] = useState(false);

  useEffect(() => {
    setSelectedFreq(household.paydayFrequency ?? '');
  }, [household.paydayFrequency]);

  // Scheduled payday deposit state
  const [incTotal, setIncTotal] = useState('');
  const [capex, setCapex] = useState('');
  const [opex, setOpex] = useState('');
  const [depDate, setDepDate] = useState(today);
  const [depNote, setDepNote] = useState('');
  const [depBusy, setDepBusy] = useState(false);

  // Ad-hoc income within current pay cycle state
  const [adhocGross, setAdhocGross] = useState('');
  const [adhocDeduction, setAdhocDeduction] = useState('');
  const [adhocDate, setAdhocDate] = useState(today);
  const [adhocNote, setAdhocNote] = useState('');
  const [showAdhocDeduction, setShowAdhocDeduction] = useState(false);
  const [adhocBusy, setAdhocBusy] = useState(false);

  // Cycle close & vault state
  const [closeNote, setCloseNote] = useState('');
  const [closeBusy, setCloseBusy] = useState(false);

  const [vaultAmt, setVaultAmt] = useState('');
  const [vaultWhy, setVaultWhy] = useState('');
  const [vaultBusy, setVaultBusy] = useState(false);

  // Pool reset voting state
  const [resetRationale, setResetRationale] = useState('');
  const [resetDeclineNote, setResetDeclineNote] = useState('');
  const [resetBusy, setResetBusy] = useState(false);

  const memberByUid = useMemo(() => {
    const map = new Map<string, HouseholdMember>();
    for (const m of members) map.set(m.uid, m);
    return map;
  }, [members]);

  const adminMembers = useMemo(
    () => members.filter((m) => m.role === 'admin'),
    [members]
  );
  const activePoolReset = useMemo(
    () => poolResets.find((p) => p.status === 'proposed') ?? null,
    [poolResets]
  );
  const pastPoolResets = useMemo(
    () => poolResets.filter((p) => p.status !== 'proposed').slice(0, 5),
    [poolResets]
  );

  const incCents = Math.round((Number(incTotal) || 0) * 100);
  const capexCents = Math.round((Number(capex) || 0) * 100);
  const opexCents = Math.round((Number(opex) || 0) * 100);
  const leftCents = incCents - capexCents - opexCents;

  const adhocGrossCents = Math.round((Number(adhocGross) || 0) * 100);
  const adhocDeductCents = showAdhocDeduction
    ? Math.max(0, Math.round((Number(adhocDeduction) || 0) * 100))
    : 0;
  const adhocNetCents = adhocGrossCents - adhocDeductCents;

  const cycleStartDate = cycle.cycleStartDate;
  const safeCycleMinDate = cycleStartDate && cycleStartDate <= today ? cycleStartDate : undefined;
  const depDateOutOfRange = Boolean(
    !depDate || (safeCycleMinDate && depDate < safeCycleMinDate) || depDate > today
  );
  const adhocDateOutOfRange = Boolean(
    !adhocDate || (safeCycleMinDate && adhocDate < safeCycleMinDate) || adhocDate > today
  );

  const cycleEntries = useMemo(() => {
    const combined = [...cycle.cycleDeposits, ...cycle.cycleAdhoc];
    return combined.sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      const aMs = a.createdAt && typeof a.createdAt.toMillis === 'function' ? a.createdAt.toMillis() : 0;
      const bMs = b.createdAt && typeof b.createdAt.toMillis === 'function' ? b.createdAt.toMillis() : 0;
      return bMs - aMs || b.id.localeCompare(a.id);
    });
  }, [cycle.cycleDeposits, cycle.cycleAdhoc]);

  if (!hasPermission(currentMember, 'treasury:manage')) {
    return (
      <div className="border border-line bg-panel rounded-xl p-8 text-center">
        <h1 className="font-serif text-3xl text-gold-bright mb-2">Admin Access Only</h1>
        <p className="text-sm text-stone">
          Treasury operations—pay days, ad-hoc income, cycle closes, and vault withdrawals—are restricted to household Admins.
        </p>
      </div>
    );
  }

  async function handleSaveFrequency() {
    if (!selectedFreq) {
      notify('Select weekly, fortnightly, or monthly first.', 'error');
      return;
    }
    setFreqBusy(true);
    try {
      await updatePaydayFrequency(household, currentMember, selectedFreq);
      notify(`Payday frequency saved: ${formatPaydayFrequency(selectedFreq)}.`, 'sage');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setFreqBusy(false);
    }
  }

  async function handleDeposit(e: FormEvent) {
    e.preventDefault();
    if (!household.paydayFrequency) {
      notify('Please set the household payday frequency first.', 'error');
      return;
    }
    if (leftCents < 0) {
      notify('Costs exceed income, so nothing can be added to the pool.', 'error');
      return;
    }
    if (depDateOutOfRange) {
      notify(
        cycleStartDate
          ? `Choose a date between ${formatShortDate(cycleStartDate)} and today.`
          : 'Choose a valid date up to today.',
        'error'
      );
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
        depNote || `${formatPaydayFrequency(household.paydayFrequency)} pay day deposit`,
        true,
        depDate,
        { household, members }
      );
      notify(`Added ${formatNzd(leftCents)} to the reward pool.`, 'sage');
      setIncTotal('');
      setCapex('');
      setOpex('');
      setDepDate(today);
      setDepNote('');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setDepBusy(false);
    }
  }

  async function handleAdhocSubmit(e: FormEvent) {
    e.preventDefault();
    if (!household.paydayFrequency) {
      notify('Please set the household payday frequency first.', 'error');
      return;
    }
    if (adhocNetCents <= 0) {
      notify('Net ad-hoc income added to the pool must be greater than $0.00.', 'error');
      return;
    }
    if (!adhocNote.trim()) {
      notify('Please enter the source or description for this ad-hoc income.', 'error');
      return;
    }
    if (adhocDateOutOfRange) {
      notify(
        cycleStartDate
          ? `Ad-hoc income must be dated within the current cycle (${formatShortDate(cycleStartDate)} – today).`
          : 'Choose a valid date up to today.',
        'error'
      );
      return;
    }
    setAdhocBusy(true);
    try {
      await submitAdhocIncome(
        household,
        currentMember,
        adhocGrossCents,
        adhocDeductCents,
        adhocDate,
        adhocNote,
        members
      );
      notify(`Added ${formatNzd(adhocNetCents)} ad-hoc income to the current cycle pool.`, 'sage');
      setAdhocGross('');
      setAdhocDeduction('');
      setAdhocDate(today);
      setAdhocNote('');
      setShowAdhocDeduction(false);
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setAdhocBusy(false);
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
        closeNote ||
          `End of ${formatPaydayFrequency(household.paydayFrequency).toLowerCase()} pay cycle sweep to savings vault`,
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

  async function handleProposePoolReset(e: FormEvent) {
    e.preventDefault();
    if (!resetRationale.trim()) {
      notify('Please provide a rationale for resetting the pool.', 'error');
      return;
    }
    if (economy.poolCents <= 0) {
      notify('The reward pool is already at $0.00.', 'error');
      return;
    }
    setResetBusy(true);
    try {
      const outcome = await proposePoolReset(
        household,
        currentMember,
        members,
        economy,
        resetRationale,
        Boolean(activePoolReset)
      );
      setResetRationale('');
      notify(
        outcome === 'approved'
          ? 'Reward pool reset to $0.00. Member balances and vault are unchanged.'
          : 'Pool reset proposed. Waiting for all Admins to vote.',
        outcome === 'approved' ? 'sage' : 'gold'
      );
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setResetBusy(false);
    }
  }

  async function handleApprovePoolReset(proposal: PoolResetProposal) {
    setResetBusy(true);
    try {
      const outcome = await approvePoolReset(household, proposal, currentMember, economy);
      setResetDeclineNote('');
      notify(
        outcome === 'approved'
          ? 'Unanimous approval reached — reward pool reset to $0.00.'
          : 'Your approval has been recorded. Waiting for remaining Admins.',
        'sage'
      );
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setResetBusy(false);
    }
  }

  async function handleDeclinePoolReset(proposal: PoolResetProposal) {
    setResetBusy(true);
    try {
      await declinePoolReset(household, proposal, currentMember, resetDeclineNote);
      setResetDeclineNote('');
      notify('Pool reset proposal declined. Reward pool remains unchanged.', 'gold');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setResetBusy(false);
    }
  }

  async function handleCancelPoolReset(proposal: PoolResetProposal) {
    setResetBusy(true);
    try {
      await cancelPoolReset(household, proposal, currentMember);
      notify('Pool reset proposal cancelled.', 'gold');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setResetBusy(false);
    }
  }

  function formatResetDate(proposal: PoolResetProposal): string {
    const src = proposal.executedAt ?? proposal.createdAt;
    if (src && typeof src.toDate === 'function') {
      return src.toDate().toLocaleDateString('en-NZ', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
    return 'Recent';
  }

  const freqChanged = Boolean(selectedFreq && selectedFreq !== household.paydayFrequency);

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-medium tracking-[0.18em] uppercase text-gold mb-1">
          Admin Treasury
        </p>
        <h1 className="font-serif text-4xl text-gold-bright">Pay Days, Cycles &amp; Vault</h1>
        <p className="text-sm text-stone mt-1">
          Set your payday schedule, record regular and ad-hoc income for the active cycle, and keep real bank balances aligned.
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

      {/* Payday Frequency Admission */}
      <section
        aria-labelledby="payday-frequency-heading"
        className={`rounded-xl p-5 sm:p-6 border ${
          hasFrequency ? 'border-line bg-panel' : 'border-gold/55 bg-panel'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-1 max-w-xl">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-gold shrink-0" />
              <h2
                id="payday-frequency-heading"
                className="font-serif text-2xl text-gold-bright"
              >
                Payday frequency
              </h2>
            </div>
            <p className="text-sm text-stone leading-relaxed">
              {hasFrequency ? (
                <>
                  Regular household pay days occur{' '}
                  <span className="text-ivory font-medium">
                    {activeOption?.label.toLowerCase()}
                  </span>{' '}
                  ({activeOption?.intervalLabel.toLowerCase()}).
                  {cycle.nextPaydayDate && (
                    <>
                      {' '}Next expected pay day:{' '}
                      <span className="font-mono text-gold-bright tabular-nums">
                        {formatShortDate(cycle.nextPaydayDate)}
                      </span>
                      .
                    </>
                  )}
                </>
              ) : (
                <span className="text-gold-bright">
                  Required: select how often household pay days occur before recording pay days or ad-hoc income.
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 shrink-0">
            <div
              role="radiogroup"
              aria-label="Payday frequency"
              className="grid grid-cols-3 gap-1 p-1 bg-obsidian border border-line-strong rounded-lg"
            >
              {PAYDAY_FREQUENCY_OPTIONS.map((opt) => {
                const active = selectedFreq === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setSelectedFreq(opt.value)}
                    className={`px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-gold text-obsidian font-semibold'
                        : 'text-stone hover:text-ivory'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {(freqChanged || !hasFrequency) && (
              <button
                type="button"
                disabled={freqBusy || !selectedFreq}
                onClick={handleSaveFrequency}
                className="px-4 py-2.5 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {freqBusy
                  ? 'Saving…'
                  : hasFrequency
                  ? 'Update schedule'
                  : 'Confirm frequency'}
              </button>
            )}
          </div>
        </div>

        {/* Active Cycle Funding Breakdown */}
        {hasFrequency && (
          <div className="mt-5 pt-4 border-t border-line grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <p className="text-stone-dim">Scheduled pay days (this cycle)</p>
              <p className="font-mono text-sm text-ivory tabular-nums mt-0.5">
                <CurrencyValue cents={cycle.paydayTotalCents} prefer="nzd" />
                <span className="text-stone-dim ml-1.5">
                  ({cycle.cycleDeposits.length})
                </span>
              </p>
            </div>
            <div>
              <p className="text-stone-dim">Ad-hoc income (this cycle)</p>
              <p className="font-mono text-sm text-sage tabular-nums mt-0.5">
                <CurrencyValue cents={cycle.adhocTotalCents} prefix={cycle.adhocTotalCents > 0 ? '+' : ''} prefer="nzd" />
                <span className="text-stone-dim ml-1.5">
                  ({cycle.cycleAdhoc.length})
                </span>
              </p>
            </div>
            <div>
              <p className="text-stone-dim">
                Total funded {cycleStartDate ? `since ${formatShortDate(cycleStartDate)}` : '(all-time open cycle)'}
              </p>
              <p className="font-mono text-sm text-gold-bright tabular-nums mt-0.5">
                <CurrencyValue cents={cycle.totalAddedCents} prefer="nzd" />
              </p>
            </div>
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Left column: Pay Day Deposit + Ad-hoc Income */}
        <div className="space-y-6">
          {/* Scheduled Pay Day Deposit */}
          <form
            onSubmit={handleDeposit}
            className={`border border-line bg-panel rounded-xl p-6 space-y-4 ${
              !hasFrequency ? 'opacity-70' : ''
            }`}
          >
            <div>
              <div className="flex items-baseline justify-between gap-2 mb-1">
                <h2 className="font-serif text-2xl text-gold-bright">Record pay day</h2>
                {hasFrequency && (
                  <span className="text-xs font-mono text-stone-dim">
                    {activeOption?.label}
                  </span>
                )}
              </div>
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

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="depDate" className="block text-xs text-stone mb-1">
                  Pay date
                </label>
                <input
                  id="depDate"
                  type="date"
                  required
                  min={safeCycleMinDate}
                  max={today}
                  value={depDate}
                  onChange={(e) => setDepDate(e.target.value)}
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-ivory"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="depNote" className="block text-xs text-stone mb-1">
                  Note (optional)
                </label>
                <input
                  id="depNote"
                  type="text"
                  maxLength={SCHEMA_LIMITS.NOTE_MAX}
                  value={depNote}
                  onChange={(e) => setDepNote(e.target.value)}
                  placeholder={activeOption?.placeholder || 'e.g. Regular pay cycle'}
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2 text-sm text-ivory placeholder:text-stone-dim"
                />
              </div>
            </div>

            {!hasFrequency && (
              <p className="text-xs text-gold">
                Confirm your payday frequency above to enable recording pay days.
              </p>
            )}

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
                disabled={!hasFrequency || depBusy || leftCents < 0 || depDateOutOfRange}
                className="px-5 py-2.5 bg-gold text-obsidian text-sm font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50"
              >
                {depBusy ? 'Recording…' : 'Record deposit'}
              </button>
            </div>
          </form>

          {/* Ad-hoc Income within Current Pay Cycle */}
          <form
            onSubmit={handleAdhocSubmit}
            className={`border border-line bg-panel rounded-xl p-6 space-y-4 ${
              !hasFrequency ? 'opacity-70' : ''
            }`}
          >
            <div>
              <div className="flex items-center gap-2 mb-1">
                <PlusCircle className="w-4 h-4 text-sage shrink-0" />
                <h2 className="font-serif text-2xl text-gold-bright">Add ad-hoc income</h2>
              </div>
              <p className="text-sm text-stone">
                Record unexpected or one-off income within the current pay cycle (bonus, side gig, tax refund, marketplace sale).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
              <DualCurrencyInput
                id="adhocGross"
                label="Amount received"
                canonicalUnit="nzd"
                min={0.01}
                step={0.01}
                required
                compact
                value={adhocGross}
                onChange={setAdhocGross}
                placeholder="150"
              />
              <div>
                <label htmlFor="adhocDate" className="block text-xs text-stone mb-1">
                  Date received
                </label>
                <input
                  id="adhocDate"
                  type="date"
                  required
                  min={safeCycleMinDate}
                  max={today}
                  value={adhocDate}
                  onChange={(e) => setAdhocDate(e.target.value)}
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-ivory"
                />
                <p className="text-[11px] text-stone-dim mt-1">
                  {cycleStartDate
                    ? `Current cycle: ${formatShortDate(cycleStartDate)} – today`
                    : 'Must be on or before today'}
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="adhocNote" className="block text-xs text-stone mb-1">
                Source / description
              </label>
              <input
                id="adhocNote"
                type="text"
                required
                maxLength={SCHEMA_LIMITS.NOTE_MAX}
                value={adhocNote}
                onChange={(e) => setAdhocNote(e.target.value)}
                placeholder="e.g. Side gig, tax refund, or sold household item"
                className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2 text-sm text-ivory placeholder:text-stone-dim"
              />
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setShowAdhocDeduction((prev) => {
                    if (prev) setAdhocDeduction('');
                    return !prev;
                  });
                }}
                className="text-xs text-gold hover:text-gold-bright underline underline-offset-4 cursor-pointer"
              >
                {showAdhocDeduction
                  ? 'Remove costs / set-aside deduction'
                  : '+ Deduct associated costs or set-aside (optional)'}
              </button>
              {showAdhocDeduction && (
                <div className="max-w-xs pt-1">
                  <DualCurrencyInput
                    id="adhocDeduction"
                    label="Costs / set-aside"
                    canonicalUnit="nzd"
                    min={0}
                    step={0.01}
                    compact
                    value={adhocDeduction}
                    onChange={setAdhocDeduction}
                    placeholder="25"
                  />
                </div>
              )}
            </div>

            {!hasFrequency && (
              <p className="text-xs text-gold">
                Confirm your payday frequency above before adding ad-hoc income.
              </p>
            )}
            {hasFrequency && adhocGrossCents > 0 && adhocNetCents <= 0 && (
              <p className="text-xs text-terracotta">
                Costs / set-aside cannot equal or exceed the amount received.
              </p>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-line">
              <span
                className={`font-mono text-sm tabular-nums ${
                  adhocGrossCents > 0 && adhocNetCents <= 0
                    ? 'text-terracotta'
                    : 'text-sage'
                }`}
              >
                Added to pool: <CurrencyValue cents={Math.max(0, adhocNetCents)} prefix={adhocNetCents > 0 ? '+' : ''} />
              </span>
              <button
                type="submit"
                disabled={
                  !hasFrequency ||
                  adhocBusy ||
                  adhocNetCents <= 0 ||
                  !adhocNote.trim() ||
                  adhocDateOutOfRange
                }
                className="px-5 py-2.5 bg-panel-elevated border border-sage/50 text-sage text-sm font-semibold rounded-lg hover:bg-sage hover:text-obsidian transition-colors cursor-pointer disabled:opacity-50"
              >
                {adhocBusy ? 'Adding…' : 'Add ad-hoc income'}
              </button>
            </div>
          </form>
        </div>

        {/* Right column: Current Cycle Inflows + Close Cycle + Vault Withdrawal */}
        <div className="space-y-6">
          {/* Current Cycle Income Entries */}
          <section className="border border-line bg-panel rounded-xl p-6 space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <h2 className="font-serif text-2xl text-gold-bright">Current cycle inflows</h2>
                <p className="text-xs text-stone mt-0.5">
                  {cycleStartDate
                    ? `Since last cycle close (${formatShortDate(cycleStartDate)})`
                    : 'All pay day and ad-hoc deposits in the open cycle'}
                </p>
              </div>
              <span className="font-mono text-xs text-gold-bright tabular-nums whitespace-nowrap">
                <CurrencyValue cents={cycle.totalAddedCents} prefer="nzd" />
              </span>
            </div>

            {cycleEntries.length === 0 ? (
              <p className="text-sm text-stone-dim py-3 border-t border-line">
                No pay day or ad-hoc income recorded in this cycle yet.
              </p>
            ) : (
              <ul className="divide-y divide-line border-t border-line max-h-72 overflow-y-auto">
                {cycleEntries.map((tx) => {
                  const isAdhoc = tx.type === 'adhoc';
                  return (
                    <li
                      key={tx.id}
                      className="py-3 flex items-start justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="text-ivory font-medium truncate">
                          {isAdhoc ? 'Ad-hoc income' : 'Pay day deposit'}
                        </p>
                        <p className="text-xs text-stone mt-0.5 break-words">
                          {tx.note || 'Pool funding deposit'}
                        </p>
                        <p className="text-[11px] text-stone-dim font-mono tabular-nums mt-0.5">
                          {formatShortDate(tx.date)}
                          {isAdhoc && tx.opex > 0 && (
                            <>
                              {' · '}Gross <CurrencyValue cents={tx.incTotal} prefer="nzd" /> −{' '}
                              <CurrencyValue cents={tx.opex} prefer="nzd" /> costs
                            </>
                          )}
                        </p>
                      </div>
                      <span
                        className={`font-mono text-xs tabular-nums whitespace-nowrap shrink-0 mt-0.5 ${
                          isAdhoc ? 'text-sage' : 'text-gold-bright'
                        }`}
                      >
                        <CurrencyValue cents={tx.leftCents} prefix="+" prefer="nzd" />
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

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
                ) to the savings vault and resets the cycle redeemed counter. Both scheduled pay days
                and ad-hoc income in this cycle are included automatically.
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

          {/* Unanimous Admin Pool Reset */}
          <section
            aria-labelledby="pool-reset-heading"
            className="border border-line bg-panel rounded-xl p-6 space-y-4"
          >
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-terracotta shrink-0" />
                  <h2 id="pool-reset-heading" className="font-serif text-2xl text-gold-bright">
                    Reset reward pool
                  </h2>
                </div>
                <span className="font-mono text-xs text-stone tabular-nums whitespace-nowrap">
                  <CurrencyValue cents={economy.poolCents} prefer="nzd" /> → $0.00
                </span>
              </div>
              <p className="text-sm text-stone leading-relaxed">
                Clears only the actual currency pool to $0.00. Earned member balances, the savings
                vault, and the cycle redeemed counter remain untouched.
                {adminMembers.length > 1
                  ? ` Requires unanimous approval from all ${adminMembers.length} Admins.`
                  : ' Because you are the only Admin, submitting executes immediately.'}
              </p>
              {cycle.lastPoolResetTx && (
                <p className="text-xs text-stone-dim pt-1">
                  Last reset: {formatShortDate(cycle.lastPoolResetTx.date)} ·{' '}
                  <span className="font-mono tabular-nums">
                    <CurrencyValue cents={cycle.lastPoolResetTx.leftCents} prefer="nzd" />
                  </span>{' '}
                  cleared
                </p>
              )}
            </div>

            {activePoolReset ? (
              <div className="pt-4 border-t border-line space-y-4">
                <div className="space-y-1.5">
                  <p className="text-xs text-stone-dim">
                    Proposed by <span className="text-ivory">{activePoolReset.proposedByName}</span>
                    {' · '}
                    {formatResetDate(activePoolReset)}
                    {' · '}
                    <span className="font-mono tabular-nums text-terracotta">
                      {activePoolReset.approvals.length}/{activePoolReset.requiredApprovers.length} approved
                    </span>
                  </p>
                  <p className="text-sm text-ivory leading-relaxed break-words">
                    “{activePoolReset.rationale}”
                  </p>
                  <p className="text-xs text-stone-dim">
                    Pool at proposal:{' '}
                    <span className="font-mono tabular-nums text-stone">
                      <CurrencyValue cents={activePoolReset.poolSnapshotCents} prefer="nzd" />
                    </span>
                    {' · '}Live pool to clear:{' '}
                    <span className="font-mono tabular-nums text-terracotta">
                      <CurrencyValue cents={economy.poolCents} prefer="nzd" />
                    </span>
                  </p>
                </div>

                {/* Admin voter breakdown */}
                <ul className="divide-y divide-line/60 border-t border-b border-line/60">
                  {activePoolReset.requiredApprovers.map((uid) => {
                    const m = memberByUid.get(uid);
                    const label = m?.displayName || (uid === activePoolReset.proposedBy ? activePoolReset.proposedByName : 'Admin');
                    const approved = activePoolReset.approvals.includes(uid);
                    const rejected = activePoolReset.rejections.includes(uid);
                    return (
                      <li
                        key={uid}
                        className="py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <span className="text-ivory truncate">
                          {label}
                          {uid === currentMember.uid ? ' (you)' : ''}
                        </span>
                        {approved ? (
                          <span className="inline-flex items-center gap-1 text-sage whitespace-nowrap">
                            <Check className="w-3.5 h-3.5" />
                            Approved
                          </span>
                        ) : rejected ? (
                          <span className="inline-flex items-center gap-1 text-terracotta whitespace-nowrap">
                            <X className="w-3.5 h-3.5" />
                            Declined
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-gold whitespace-nowrap">
                            <Clock className="w-3.5 h-3.5" />
                            Waiting
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>

                {canVoteOnPoolReset(currentMember, activePoolReset) && (
                  <div className="space-y-3">
                    <input
                      type="text"
                      maxLength={SCHEMA_LIMITS.DECISION_NOTE_MAX}
                      value={resetDeclineNote}
                      onChange={(e) => setResetDeclineNote(e.target.value)}
                      placeholder="Optional note if declining…"
                      className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-xs text-ivory placeholder:text-stone-dim"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={resetBusy}
                        onClick={() => handleApprovePoolReset(activePoolReset)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-terracotta text-obsidian text-xs font-semibold rounded-lg hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>
                          {activePoolReset.approvals.length + 1 >= activePoolReset.requiredApprovers.length
                            ? 'Approve & reset pool'
                            : 'Approve reset'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={resetBusy}
                        onClick={() => handleDeclinePoolReset(activePoolReset)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 border border-line-strong text-stone hover:text-terracotta text-xs rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Decline</span>
                      </button>
                    </div>
                  </div>
                )}

                {!canVoteOnPoolReset(currentMember, activePoolReset) &&
                  activePoolReset.approvals.includes(currentMember.uid) && (
                    <p className="text-xs text-sage">
                      You have approved this proposal. Waiting for the remaining Admin votes.
                    </p>
                  )}

                {canCancelPoolReset(currentMember, activePoolReset) && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={resetBusy}
                      onClick={() => handleCancelPoolReset(activePoolReset)}
                      className="text-xs text-stone hover:text-terracotta transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      Cancel proposal
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleProposePoolReset} className="space-y-3 pt-2 border-t border-line">
                <div>
                  <div className="flex items-baseline justify-between gap-2 mb-1">
                    <label htmlFor="poolResetRationale" className="text-xs text-stone">
                      Rationale (required)
                    </label>
                    <span className="font-mono text-[11px] text-stone-dim tabular-nums">
                      {resetRationale.length}/{SCHEMA_LIMITS.POOL_RESET_RATIONALE_MAX}
                    </span>
                  </div>
                  <textarea
                    id="poolResetRationale"
                    rows={2}
                    required
                    maxLength={SCHEMA_LIMITS.POOL_RESET_RATIONALE_MAX}
                    value={resetRationale}
                    onChange={(e) => setResetRationale(e.target.value)}
                    placeholder="Explain why the currency pool is being reset to $0.00…"
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2 text-sm text-ivory placeholder:text-stone-dim resize-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={resetBusy || economy.poolCents <= 0 || !resetRationale.trim()}
                  className="px-5 py-2.5 border border-terracotta/50 text-terracotta text-sm font-medium rounded-lg hover:bg-terracotta hover:text-obsidian transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {resetBusy
                    ? 'Submitting…'
                    : adminMembers.length > 1
                    ? 'Propose pool reset'
                    : 'Reset pool to $0.00'}
                </button>
              </form>
            )}

            {pastPoolResets.length > 0 && (
              <div className="pt-4 border-t border-line space-y-2">
                <p className="text-xs text-stone font-medium">Recent pool reset votes</p>
                <ul className="divide-y divide-line/60">
                  {pastPoolResets.map((pr) => {
                    const tone =
                      pr.status === 'approved'
                        ? 'text-sage'
                        : pr.status === 'rejected'
                        ? 'text-terracotta'
                        : 'text-stone-dim';
                    const statusLabel =
                      pr.status === 'approved'
                        ? 'Executed'
                        : pr.status === 'rejected'
                        ? 'Declined'
                        : 'Cancelled';
                    return (
                      <li key={pr.id} className="py-2.5 space-y-0.5 text-xs">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-stone-dim font-mono tabular-nums">
                            {formatResetDate(pr)} · {pr.proposedByName}
                          </span>
                          <span className={`${tone} whitespace-nowrap`}>
                            {statusLabel}
                            {pr.status === 'approved' ? (
                              <>
                                {' · '}
                                <span className="font-mono tabular-nums">
                                  <CurrencyValue cents={pr.poolSnapshotCents} prefer="nzd" />
                                </span>
                              </>
                            ) : null}
                          </span>
                        </div>
                        <p className="text-ivory/90 break-words">“{pr.rationale}”</p>
                        {pr.rejectionNote && (
                          <p className="text-stone-dim break-words">Note: {pr.rejectionNote}</p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
