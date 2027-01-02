import { useState, type ReactNode } from 'react';
import { Check, ExternalLink, X } from 'lucide-react';
import {
  formatPaydayFrequency,
  formatShortDate,
  formatTxRateBreakdown,
  getMemberColor,
  quoteCashout,
  PLK_PER_NCL,
} from '../lib/economy';
import { CurrencyValue } from './CurrencyValue';
import { friendlyFirestoreMessage } from '../lib/firebase';
import { sanitizeSafeUrl } from '../lib/crypto';
import { decideTransaction, seedSampleLedgerEntries } from '../lib/householdService';
import {
  canCancelTransaction,
  canDecideTransaction,
  canVoteOnPoolReset,
  hasPermission,
  isSelfApprovalBlocked,
} from '../lib/rbac';
import type {
  AppView,
  DerivedEconomy,
  Household,
  HouseholdGoal,
  HouseholdMember,
  HouseholdTask,
  LedgerTransaction,
  PoolResetProposal,
} from '../types';

interface DashboardViewProps {
  household: Household;
  currentMember: HouseholdMember;
  members: HouseholdMember[];
  economy: DerivedEconomy;
  goals: HouseholdGoal[];
  tasks: HouseholdTask[];
  transactions: LedgerTransaction[];
  poolResets: PoolResetProposal[];
  onNavigate: (view: AppView) => void;
  notify: (msg: string, tone?: 'gold' | 'error' | 'sage') => void;
}

export function DashboardView({
  household,
  currentMember,
  members,
  economy,
  goals,
  tasks,
  transactions,
  poolResets,
  onNavigate,
  notify,
}: DashboardViewProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [decisionNotes, setDecisionNotes] = useState<Record<string, string>>({});
  const [seeding, setSeeding] = useState(false);

  const isAdmin = hasPermission(currentMember, 'transactions:approve');
  const adminCount = members.filter((m) => m.role === 'admin').length;
  const activePoolReset = isAdmin
    ? poolResets.find((p) => p.status === 'proposed') ?? null
    : null;
  const needsMyPoolResetVote = activePoolReset
    ? canVoteOnPoolReset(currentMember, activePoolReset)
    : false;
  const canSeedSample = hasPermission(currentMember, 'sample:seed');
  const myBalPlk = economy.balances[currentMember.uid] ?? 0;
  const myPendingPlk = economy.pendingOutflows[currentMember.uid] ?? 0;
  const myNzdCents = Math.floor(myBalPlk * economy.rateCentsPerPlk);

  const pending = transactions.filter((t) => t.status === 'pending');
  const visiblePending = isAdmin
    ? pending
    : pending.filter((t) => t.by === currentMember.uid);
  const otherPendingCount = isAdmin ? 0 : pending.length - visiblePending.length;
  const recent = transactions.slice(0, 6);
  const activeGoals = goals.filter((g) => g.status === 'active').slice(0, 3);
  const goalsNeedingMe = goals.filter(
    (g) =>
      g.status === 'proposed' &&
      g.requiredApprovers.includes(currentMember.uid) &&
      !g.approvals.includes(currentMember.uid)
  );

  async function handleDecision(
    tx: LedgerTransaction,
    status: 'approved' | 'rejected' | 'cancelled'
  ) {
    setBusyId(tx.id);
    try {
      await decideTransaction(
        household,
        tx,
        currentMember,
        status,
        economy,
        decisionNotes[tx.id] || '',
        members
      );
      setDecisionNotes((prev) => {
        const next = { ...prev };
        delete next[tx.id];
        return next;
      });
      notify(
        status === 'approved'
          ? 'Transaction approved and recorded.'
          : status === 'rejected'
          ? 'Transaction declined.'
          : 'Request cancelled.',
        status === 'approved' ? 'sage' : 'gold'
      );
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleSeedSample() {
    setSeeding(true);
    try {
      await seedSampleLedgerEntries(household, currentMember, tasks);
      notify('Sample payday and habit entries added.', 'sage');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setSeeding(false);
    }
  }

  function txSummary(tx: LedgerTransaction): { title: string; detail: string; value: ReactNode } {
    switch (tx.type) {
      case 'earn': {
        const rateText = formatTxRateBreakdown(tx);
        const detail = rateText
          ? tx.note
            ? `${rateText} · ${tx.note}`
            : rateText
          : tx.note || 'Proof attached';
        return {
          title: tx.taskName || 'Task claim',
          detail,
          value: <CurrencyValue plk={tx.amt} prefix="+" />,
        };
      }
      case 'cashout': {
        const est = quoteCashout(economy.rateCentsPerPlk, household.feeCash, tx.amt);
        const lockedCents = tx.status === 'approved' ? tx.netCents : est.netCents;
        return {
          title: 'NZD cash-out',
          detail: tx.note || 'Pool redemption',
          value: (
            <CurrencyValue
              plk={tx.amt}
              prefix="−"
              lockedCents={lockedCents}
              altNote={
                tx.status === 'approved'
                  ? 'Locked payout after fee'
                  : `Est. net payout (${household.feeCash}% fee)`
              }
            />
          ),
        };
      }
      case 'reward':
        return {
          title: tx.rewardTitle || 'Reward redemption',
          detail: tx.note || (tx.netCents > 0 ? 'Cash-backed reward' : 'Household perk'),
          value: (
            <CurrencyValue
              plk={tx.amt}
              prefix="−"
              lockedCents={tx.netCents > 0 ? tx.netCents : undefined}
              altNote={tx.netCents > 0 ? 'Cash-backed pool amount' : undefined}
            />
          ),
        };
      case 'transfer':
        return {
          title: `Transfer to ${tx.targetName || 'member'}`,
          detail: tx.note || 'Peer agreement',
          value: (
            <span className="inline-flex items-center gap-1.5 flex-wrap justify-end">
              <CurrencyValue plk={tx.amt} />
              <span className="text-stone-dim">· fee</span>
              <CurrencyValue plk={tx.feePlk} />
            </span>
          ),
        };
      case 'deposit':
        return {
          title: 'Pay day deposit',
          detail: tx.note || 'Pool funding deposit',
          value: <CurrencyValue cents={tx.leftCents} prefix="+" />,
        };
      case 'adhoc':
        return {
          title: 'Ad-hoc income',
          detail: tx.note || 'Extra cycle income',
          value: <CurrencyValue cents={tx.leftCents} prefix="+" />,
        };
      case 'close':
        return {
          title: 'Cycle close sweep',
          detail: tx.note || 'Unclaimed pool moved to vault',
          value: (
            <CurrencyValue
              cents={tx.status === 'approved' ? tx.sweptCents : economy.sweepableCents}
            />
          ),
        };
      case 'vault':
        return {
          title: 'Vault withdrawal',
          detail: tx.note || 'Approved purpose',
          value: <CurrencyValue cents={tx.vaultCents} prefix="−" />,
        };
      case 'pool_reset':
        return {
          title: 'Pool reset',
          detail: tx.note || 'Reward pool cleared to $0.00',
          value: <CurrencyValue cents={tx.leftCents} prefix="−" prefer="nzd" />,
        };
      default:
        return {
          title: 'Rule update',
          detail: tx.note || 'Settings updated',
          value: '—',
        };
    }
  }

  return (
    <div className="space-y-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] uppercase text-gold mb-1">
            Household Treasury
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl text-gold-bright leading-tight">
            {household.name}
          </h1>
          <p className="text-sm text-stone mt-1">
            {household.paydayFrequency ? `${formatPaydayFrequency(household.paydayFrequency)} cycle · ` : ''}
            Cycle target <CurrencyValue plk={household.target} /> · Cash-out fee {household.feeCash}% · Transfer fee {household.feeXfer}%
          </p>
        </div>
        {canSeedSample && transactions.length === 0 && (
          <button
            type="button"
            onClick={handleSeedSample}
            disabled={seeding}
            className="px-4 py-2 border border-line-strong text-gold-bright text-sm rounded-lg hover:bg-panel-elevated transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {seeding ? 'Loading sample…' : 'Load sample cycle'}
          </button>
        )}
      </div>

      {/* KPI Row — 2 compact cols on phone, 4 balanced cols on desktop */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <div className="border border-line bg-panel rounded-xl p-4 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs text-stone mb-1.5 sm:mb-2">Reward pool</p>
          <p className="font-serif text-2xl sm:text-3xl text-gold-bright tabular-nums truncate">
            <CurrencyValue cents={economy.poolCents} />
          </p>
          <p className="text-[11px] sm:text-xs text-stone-dim mt-1.5 sm:mt-2 font-mono tabular-nums truncate">
            <CurrencyValue plk={economy.basePlk} /> supply base
          </p>
        </div>

        <div className="border border-line bg-panel rounded-xl p-4 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs text-stone mb-1.5 sm:mb-2">Savings vault</p>
          <p className="font-serif text-2xl sm:text-3xl text-gold-bright tabular-nums truncate">
            <CurrencyValue cents={economy.vaultCents} />
          </p>
          <p className="text-[11px] sm:text-xs text-stone-dim mt-1.5 sm:mt-2 truncate">
            {household.sweep}% sweep at close
          </p>
        </div>

        <div className="border border-line bg-panel rounded-xl p-4 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs text-stone mb-1.5 sm:mb-2">Your wallet</p>
          <p className="font-serif text-2xl sm:text-3xl text-gold-bright tabular-nums truncate">
            <CurrencyValue plk={myBalPlk} prefix="ℏ " />
          </p>
          <p className="text-[11px] sm:text-xs text-stone-dim mt-1.5 sm:mt-2 font-mono tabular-nums truncate">
            ≈ <CurrencyValue cents={myNzdCents} prefer="nzd" />
            {myPendingPlk > 0 ? (
              <>
                {' · '}
                <CurrencyValue plk={myPendingPlk} /> pending
              </>
            ) : null}
          </p>
        </div>

        <div className="border border-line bg-panel rounded-xl p-4 sm:p-5 min-w-0">
          <p className="text-[11px] sm:text-xs text-stone mb-1.5 sm:mb-2">Exchange rate</p>
          <p className="font-serif text-2xl sm:text-3xl text-gold-bright tabular-nums truncate">
            <CurrencyValue cents={economy.nclValueCents} plk={PLK_PER_NCL} prefer="nzd" />
          </p>
          <p className="text-[11px] sm:text-xs text-stone-dim mt-1.5 sm:mt-2 font-mono tabular-nums truncate">
            per 1 NCL (100 QRK)
          </p>
        </div>
      </div>

      {/* Claims on the pool bar */}
      <section className="border border-line bg-panel rounded-xl p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
          <h2 className="font-serif text-2xl text-gold-bright">Claims on the pool</h2>
          <span className="font-mono text-xs text-stone tabular-nums">
            <CurrencyValue plk={economy.supplyPlk} /> issued · {economy.unclaimedPct.toFixed(1)}% unclaimed
          </span>
        </div>

        <div className="h-3.5 w-full rounded-sm overflow-hidden bg-panel-elevated flex gap-[2px]">
          {economy.memberShares.map((m) => (
            <div
              key={m.uid}
              style={{
                width: `${Math.max(0, Math.min(100, m.claimPct))}%`,
                backgroundColor: getMemberColor(m.colorIndex),
              }}
              title={`${m.displayName}: ${m.claimPct.toFixed(2)}%`}
              className="h-full transition-all duration-300"
            />
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-stone">
          {economy.memberShares.map((m) => (
            <div key={m.uid} className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                style={{ backgroundColor: getMemberColor(m.colorIndex) }}
                aria-hidden="true"
              />
              <span className="text-ivory">{m.displayName}</span>
              <span className="font-mono tabular-nums text-stone-dim">
                <CurrencyValue plk={m.balPlk} /> ({m.claimPct.toFixed(1)}%)
              </span>
            </div>
          ))}
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-[2px] bg-panel-elevated border border-line shrink-0" aria-hidden="true" />
            <span>Unclaimed</span>
            <span className="font-mono tabular-nums text-stone-dim">
              {economy.unclaimedPct.toFixed(1)}%
            </span>
          </div>
        </div>

        {economy.hasNegativeWarning && (
          <p className="mt-4 text-xs text-terracotta">
            Warning: A wallet, pool, or vault balance is below zero. Please review recent ledger entries with an Admin.
          </p>
        )}
      </section>

      {/* Active Pool Reset Vote Prompt (Admin only) */}
      {activePoolReset && (
        <section className="border border-terracotta/45 bg-panel rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="text-xs text-terracotta font-medium">
              {needsMyPoolResetVote ? 'Action required · Pool reset vote' : 'Open pool reset vote'}
              {' · '}
              <span className="font-mono tabular-nums text-stone">
                {activePoolReset.approvals.length}/{activePoolReset.requiredApprovers.length} admins approved
              </span>
            </p>
            <p className="text-sm text-ivory break-words">
              {activePoolReset.proposedByName} proposed resetting the reward pool to $0.00: “{activePoolReset.rationale}”
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('treasury')}
            className="px-4 py-2 bg-panel-elevated border border-terracotta/50 text-gold-bright text-xs font-medium rounded-lg hover:bg-terracotta hover:text-obsidian transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            {needsMyPoolResetVote ? 'Review & vote' : 'View vote status'}
          </button>
        </section>
      )}

      {/* Approval Queue (Admin review queue / Member own requests) */}
      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-4 mb-4">
          <div>
            <h2 className="font-serif text-2xl text-gold-bright">
              {isAdmin ? 'Admin approval queue' : 'Your pending requests'}
            </h2>
            {!isAdmin && otherPendingCount > 0 && (
              <p className="text-xs text-stone-dim mt-0.5">
                {otherPendingCount} other household {otherPendingCount === 1 ? 'request is' : 'requests are'} awaiting Admin review.
              </p>
            )}
          </div>
          <span className="text-xs text-stone font-mono tabular-nums">
            {visiblePending.length} pending
          </span>
        </div>

        {visiblePending.length === 0 ? (
          <div className="border border-line bg-panel rounded-xl px-6 py-8 text-sm text-stone flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <span>
              {isAdmin
                ? 'No claims or redemptions are waiting for Admin review.'
                : 'You have no pending claims or redemption requests.'}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('earn')}
                className="px-4 py-2 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer whitespace-nowrap"
              >
                Submit a claim
              </button>
              {isAdmin && economy.poolCents === 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('treasury')}
                  className="px-4 py-2 border border-line-strong text-gold-bright text-xs rounded-lg hover:bg-panel-elevated transition-colors cursor-pointer whitespace-nowrap"
                >
                  Record pay day
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {visiblePending.map((tx) => {
              const info = txSummary(tx);
              const canDecide = canDecideTransaction(currentMember, tx);
              const selfBlocked = isSelfApprovalBlocked(currentMember, tx);
              const canCancel = canCancelTransaction(currentMember, tx);
              const isBusy = busyId === tx.id;
              return (
                <div
                  key={tx.id}
                  className="border border-line bg-panel rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="text-sm font-semibold text-gold-bright">{info.title}</span>
                      <span className="font-mono text-xs text-gold tabular-nums whitespace-nowrap">
                        {info.value}
                      </span>
                    </div>
                    <p className="text-xs text-stone-dim">
                      {tx.byName}
                      {tx.by === currentMember.uid && isAdmin ? ' (your request)' : ''}
                      {' · '}
                      {formatShortDate(tx.date)} · Pending review
                    </p>
                    <p className="text-sm text-stone leading-relaxed break-words">
                      {info.detail}
                    </p>
                    {sanitizeSafeUrl(tx.proofUrl) && (
                      <a
                        href={sanitizeSafeUrl(tx.proofUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-gold hover:text-gold-bright underline underline-offset-4"
                      >
                        <span>View proof link</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {tx.photoData && (
                      <img
                        src={tx.photoData}
                        alt={`Proof submitted by ${tx.byName}`}
                        referrerPolicy="no-referrer"
                        className="mt-2 max-h-36 rounded-lg border border-line object-cover"
                      />
                    )}
                  </div>

                  <div className="pt-3 border-t border-line space-y-3">
                    {canDecide && (
                      <input
                        type="text"
                        maxLength={200}
                        placeholder="Optional decision note…"
                        value={decisionNotes[tx.id] || ''}
                        onChange={(e) =>
                          setDecisionNotes((prev) => ({ ...prev, [tx.id]: e.target.value }))
                        }
                        className="w-full bg-obsidian border border-line rounded-lg px-3 py-1.5 text-xs text-ivory placeholder:text-stone-dim"
                      />
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {canDecide ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDecision(tx, 'approved')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDecision(tx, 'rejected')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 border border-line-strong text-terracotta text-xs rounded-lg hover:bg-panel-elevated transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Decline</span>
                          </button>
                        </div>
                      ) : selfBlocked ? (
                        <span className="text-xs text-gold">
                          Requires a different Admin to review
                          {adminCount < 2 ? ' (promote a second Admin in Settings)' : ''}
                        </span>
                      ) : (
                        <span className="text-xs text-stone-dim">Waiting for Admin approval</span>
                      )}

                      {canCancel && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDecision(tx, 'cancelled')}
                          className="text-xs text-stone hover:text-terracotta transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          Cancel request
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Goals Snapshot */}
      {(activeGoals.length > 0 || goalsNeedingMe.length > 0) && (
        <section>
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <h2 className="font-serif text-2xl text-gold-bright">
              Household &amp; personal goals
              {goalsNeedingMe.length > 0 && (
                <span className="text-sm font-sans font-normal text-gold ml-2">
                  · {goalsNeedingMe.length} awaiting your sign-off
                </span>
              )}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('goals')}
              className="text-xs text-gold hover:text-gold-bright underline underline-offset-4 cursor-pointer whitespace-nowrap"
            >
              Manage goals
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {activeGoals.map((g) => {
              const pct =
                g.targetValue > 0
                  ? Math.min(100, Math.round((g.currentValue / g.targetValue) * 100))
                  : 0;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onNavigate('goals')}
                  className="text-left border border-line bg-panel hover:bg-panel-hover rounded-xl p-4 space-y-2.5 transition-colors cursor-pointer"
                >
                  <p className="text-xs text-stone-dim">
                    {g.scope === 'shared' ? 'Shared goal' : 'Personal'} · {g.ownerName}
                  </p>
                  <p className="font-serif text-xl text-gold-bright leading-snug truncate">
                    {g.title}
                  </p>
                  <div className="h-1.5 w-full rounded-full bg-obsidian overflow-hidden">
                    <div
                      className="h-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: 'var(--color-gold)' }}
                    />
                  </div>
                  <p className="font-mono text-xs text-stone tabular-nums">
                    {g.currentValue.toLocaleString('en-NZ')} /{' '}
                    {g.targetValue.toLocaleString('en-NZ')} {g.unit} ({pct}%)
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Recent Ledger Activity */}
      <section>
        <div className="flex items-baseline justify-between gap-4 mb-4">
          <h2 className="font-serif text-2xl text-gold-bright">Recent activity</h2>
          <button
            type="button"
            onClick={() => onNavigate('ledger')}
            className="text-xs text-gold hover:text-gold-bright underline underline-offset-4 cursor-pointer whitespace-nowrap"
          >
            View full ledger
          </button>
        </div>

        <div className="border border-line bg-panel rounded-xl overflow-x-auto">
          <table className="w-full min-w-[600px] text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-line text-xs text-stone">
                <th className="py-3 px-4 font-medium">Date</th>
                <th className="py-3 px-4 font-medium">Member</th>
                <th className="py-3 px-4 font-medium">Entry</th>
                <th className="py-3 px-4 font-medium text-right">Amount</th>
                <th className="py-3 px-4 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody>
              {recent.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 px-4 text-center text-stone text-sm">
                    No ledger entries yet. {isAdmin ? 'Record a pay day or load a sample cycle to get started.' : 'Submit your first completed task to earn tokens.'}
                  </td>
                </tr>
              ) : (
                recent.map((tx) => {
                  const info = txSummary(tx);
                  const statusTone =
                    tx.status === 'approved'
                      ? 'text-sage'
                      : tx.status === 'pending'
                      ? 'text-gold'
                      : 'text-terracotta';
                  return (
                    <tr
                      key={tx.id}
                      className="border-b border-line/60 last:border-b-0 hover:bg-panel-elevated/60 transition-colors"
                    >
                      <td className="py-3 px-4 text-xs text-stone font-mono tabular-nums whitespace-nowrap">
                        {tx.date}
                      </td>
                      <td className="py-3 px-4 text-ivory whitespace-nowrap">{tx.byName}</td>
                      <td className="py-3 px-4 text-stone truncate max-w-[280px]">{info.title}</td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-gold-bright tabular-nums whitespace-nowrap">
                        {info.value}
                      </td>
                      <td className={`py-3 px-4 text-right text-xs capitalize whitespace-nowrap ${statusTone}`}>
                        {tx.status}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
