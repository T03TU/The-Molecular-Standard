import { useMemo, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import {
  PLK_PER_NCL,
  PLK_PER_QRK,
  quoteCashout,
} from '../lib/economy';
import { CurrencyValue } from './CurrencyValue';
import { DualCurrencyInput } from './DualCurrencyInput';
import { friendlyFirestoreMessage } from '../lib/firebase';
import {
  submitCashoutRequest,
  submitRewardRedemption,
  submitTransfer,
} from '../lib/householdService';
import type {
  DerivedEconomy,
  Household,
  HouseholdMember,
  HouseholdReward,
} from '../types';
import { SCHEMA_LIMITS } from '../types';

interface RedeemViewProps {
  household: Household;
  currentMember: HouseholdMember;
  members: HouseholdMember[];
  economy: DerivedEconomy;
  rewards: HouseholdReward[];
  notify: (msg: string, tone?: 'gold' | 'error' | 'sage') => void;
}

type RedeemTab = 'catalog' | 'cashout' | 'transfer';

export function RedeemView({
  household,
  currentMember,
  members,
  economy,
  rewards,
  notify,
}: RedeemViewProps) {
  const [tab, setTab] = useState<RedeemTab>('catalog');
  const activeRewards = useMemo(() => rewards.filter((r) => r.active), [rewards]);
  const otherMembers = useMemo(
    () => members.filter((m) => m.uid !== currentMember.uid),
    [members, currentMember.uid]
  );

  const myBalPlk = economy.balances[currentMember.uid] ?? 0;
  const myPendingPlk = economy.pendingOutflows[currentMember.uid] ?? 0;
  const availablePlk = Math.max(0, myBalPlk - myPendingPlk);

  // Catalog redemption modal state
  const [selectedReward, setSelectedReward] = useState<HouseholdReward | null>(null);
  const [rewardNote, setRewardNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Cash-out state
  const [cashQrk, setCashQrk] = useState('');
  const [cashNote, setCashNote] = useState('');

  // Transfer state
  const [xferTo, setXferTo] = useState('');
  const [xferQrk, setXferQrk] = useState('');
  const [xferTerms, setXferTerms] = useState('');

  const cashAmtPlk = Math.round((Number(cashQrk) || 0) * PLK_PER_QRK);
  const cashQuote = quoteCashout(economy.rateCentsPerPlk, household.feeCash, cashAmtPlk);

  const xferAmtPlk = Math.round((Number(xferQrk) || 0) * PLK_PER_QRK);
  const xferFeePlk = Math.round((xferAmtPlk * household.feeXfer) / 100);
  const xferNetPlk = Math.max(0, xferAmtPlk - xferFeePlk);

  const effectiveXferTo = otherMembers.some((m) => m.uid === xferTo)
    ? xferTo
    : otherMembers[0]?.uid || '';

  async function handleRedeemReward(e: FormEvent) {
    e.preventDefault();
    if (!selectedReward) return;
    if (selectedReward.costPlk > availablePlk) {
      notify('Not enough available tokens for this reward.', 'error');
      return;
    }
    setBusy(true);
    try {
      await submitRewardRedemption(
        household.id,
        currentMember,
        selectedReward,
        rewardNote,
        { household, members }
      );
      notify(`Redemption requested for "${selectedReward.title}".`, 'sage');
      setSelectedReward(null);
      setRewardNote('');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleCashout(e: FormEvent) {
    e.preventDefault();
    if (cashAmtPlk <= 0) {
      notify('Enter a valid token amount greater than zero.', 'error');
      return;
    }
    if (cashAmtPlk > availablePlk) {
      notify('Not enough available tokens after pending requests.', 'error');
      return;
    }
    if (economy.poolCents <= 0) {
      notify('The reward pool is currently empty. Ask an Admin to record a pay day first.', 'error');
      return;
    }
    setBusy(true);
    try {
      await submitCashoutRequest(household.id, currentMember, cashAmtPlk, cashNote, {
        household,
        members,
      });
      notify('Cash-out requested. Rate will lock on Admin approval.', 'sage');
      setCashQrk('');
      setCashNote('');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleTransfer(e: FormEvent) {
    e.preventDefault();
    const recipient = otherMembers.find((m) => m.uid === effectiveXferTo);
    if (!recipient) {
      notify('Invite another household member before transferring tokens.', 'error');
      return;
    }
    if (xferAmtPlk < PLK_PER_QRK) {
      notify('Transfer at least 1 QRK.', 'error');
      return;
    }
    if (xferAmtPlk > availablePlk) {
      notify('Not enough available tokens after pending requests.', 'error');
      return;
    }
    setBusy(true);
    try {
      await submitTransfer(
        household.id,
        currentMember,
        recipient,
        xferAmtPlk,
        household.feeXfer,
        xferTerms,
        { household, members }
      );
      notify(`Transfer offered to ${recipient.displayName}. Waiting for approval.`, 'sage');
      setXferQrk('');
      setXferTerms('');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] uppercase text-gold mb-1">
            Spend &amp; Transfer
          </p>
          <h1 className="font-serif text-4xl text-gold-bright">Redeem Tokens</h1>
          <p className="text-sm text-stone mt-1 font-mono tabular-nums">
            Available balance: <CurrencyValue plk={availablePlk} prefix="ℏ " />
            {myPendingPlk > 0 ? (
              <>
                {' ('}
                <CurrencyValue plk={myPendingPlk} />
                {' reserved in pending)'}
              </>
            ) : null}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-panel border border-line rounded-lg max-w-full overflow-x-auto">
          {([
            ['catalog', 'Reward catalog'],
            ['cashout', 'NZD cash-out'],
            ['transfer', 'Transfer'],
          ] as const).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setTab(val)}
              className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                tab === val ? 'bg-gold text-obsidian' : 'text-stone hover:text-ivory'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Custom Reward Catalog */}
      {tab === 'catalog' && (
        <>
          {activeRewards.length === 0 ? (
            <div className="border border-line bg-panel rounded-xl px-6 py-10 text-center text-sm text-stone">
              No rewards are listed yet. Admins can add custom perks and experiences in Settings.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeRewards.map((reward) => {
                const canAfford = availablePlk >= reward.costPlk;
                return (
                  <div
                    key={reward.id}
                    className="border border-line bg-panel rounded-xl p-6 flex flex-col justify-between gap-5"
                  >
                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between gap-3">
                        <h2 className="font-serif text-2xl text-gold-bright leading-snug">
                          {reward.title}
                        </h2>
                        <span className="font-mono text-sm text-gold tabular-nums whitespace-nowrap shrink-0">
                          <CurrencyValue plk={reward.costPlk} />
                        </span>
                      </div>
                      <p className="text-xs text-stone-dim">
                        {reward.category}
                        {' · '}
                        {reward.cashBackedCents > 0 ? (
                          <>
                            Cash-backed <CurrencyValue cents={reward.cashBackedCents} /> from pool
                          </>
                        ) : (
                          'Household perk (zero pool cash impact)'
                        )}
                      </p>
                      <p className="text-sm text-stone leading-relaxed">
                        {reward.description || 'Redeemable household reward.'}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-line flex items-center justify-between gap-3">
                      <span className={`text-xs ${canAfford ? 'text-sage' : 'text-stone-dim'}`}>
                        {canAfford ? (
                          'Ready to redeem'
                        ) : (
                          <>
                            Need <CurrencyValue plk={reward.costPlk - availablePlk} /> more
                          </>
                        )}
                      </span>
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => {
                          setSelectedReward(reward);
                          setRewardNote('');
                        }}
                        className="px-4 py-2 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                      >
                        Redeem reward
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* NZD Cash-Out */}
      {tab === 'cashout' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCashout}
            className="lg:col-span-7 border border-line bg-panel rounded-xl p-6 space-y-5"
          >
            <div>
              <h2 className="font-serif text-2xl text-gold-bright mb-1">Request NZD cash-out</h2>
              <p className="text-sm text-stone">
                Tokens are burned on approval. The {household.feeCash}% fee stays inside the pool,
                lifting the value of everyone’s remaining tokens.
              </p>
            </div>

            <DualCurrencyInput
              id="cashQrk"
              label="Amount to redeem"
              canonicalUnit="qrk"
              min={0.01}
              step={0.01}
              required
              value={cashQrk}
              onChange={setCashQrk}
              placeholder="e.g. 200"
            />

            <div>
              <label htmlFor="cashNote" className="block text-xs text-stone mb-1.5">
                What it’s for
              </label>
              <input
                id="cashNote"
                type="text"
                required
                maxLength={SCHEMA_LIMITS.NOTE_MAX}
                value={cashNote}
                onChange={(e) => setCashNote(e.target.value)}
                placeholder="e.g. Weekend coffee and movie outing"
                className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory placeholder:text-stone-dim"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="px-5 py-2.5 bg-gold text-obsidian text-sm font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-60"
            >
              {busy ? 'Submitting…' : 'Request cash-out'}
            </button>
          </form>

          <div className="lg:col-span-5 border border-line bg-panel rounded-xl p-6 space-y-4">
            <h3 className="font-serif text-2xl text-gold-bright">Live estimate</h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between gap-2 pb-2 border-b border-line/60">
                <span className="text-stone">Current rate</span>
                <span className="font-mono tabular-nums text-ivory">
                  <CurrencyValue cents={economy.nclValueCents} plk={PLK_PER_NCL} prefer="nzd" suffix=" / NCL" />
                </span>
              </div>
              <div className="flex justify-between gap-2 pb-2 border-b border-line/60">
                <span className="text-stone">Gross value</span>
                <span className="font-mono tabular-nums text-ivory">
                  <CurrencyValue cents={cashQuote.grossCents} prefer="nzd" />
                </span>
              </div>
              <div className="flex justify-between gap-2 pb-2 border-b border-line/60">
                <span className="text-stone">Pool fee ({household.feeCash}%)</span>
                <span className="font-mono tabular-nums text-terracotta">
                  <CurrencyValue cents={cashQuote.feeCents} prefix="−" prefer="nzd" />
                </span>
              </div>
              <div className="flex justify-between gap-2 pt-1">
                <span className="font-medium text-ivory">Estimated payout</span>
                <span className="font-serif text-2xl tabular-nums text-gold-bright">
                  <CurrencyValue cents={cashQuote.netCents} prefer="nzd" />
                </span>
              </div>
            </div>
            <p className="text-xs text-stone-dim leading-relaxed pt-2">
              The final payout amount locks at the exact exchange rate when an Admin approves your
              request.
            </p>
          </div>
        </div>
      )}

      {/* Transfer to Member */}
      {tab === 'transfer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleTransfer}
            className="lg:col-span-7 border border-line bg-panel rounded-xl p-6 space-y-5"
          >
            <div>
              <h2 className="font-serif text-2xl text-gold-bright mb-1">Transfer to member</h2>
              <p className="text-sm text-stone">
                Send tokens for chores, favors, or agreements. The {household.feeXfer}% fee is
                burned while the backing dollars stay in the reward pool.
              </p>
            </div>

            {otherMembers.length === 0 ? (
              <p className="text-sm text-stone-dim py-4">
                No other household members have joined yet. Ask a household Admin to share the
                invite code from Settings to enable transfers.
              </p>
            ) : (
              <>
                <div>
                  <label htmlFor="xferTo" className="block text-xs text-stone mb-1.5">
                    Recipient
                  </label>
                  <select
                    id="xferTo"
                    value={effectiveXferTo}
                    onChange={(e) => setXferTo(e.target.value)}
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory"
                  >
                    {otherMembers.map((m) => (
                      <option key={m.uid} value={m.uid}>
                        {m.displayName} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>

                <DualCurrencyInput
                  id="xferQrk"
                  label="Amount to send"
                  canonicalUnit="qrk"
                  min={1}
                  step={0.01}
                  required
                  value={xferQrk}
                  onChange={setXferQrk}
                  placeholder="e.g. 50"
                />

                <div>
                  <label htmlFor="xferTerms" className="block text-xs text-stone mb-1.5">
                    Proof of contract (what’s agreed)
                  </label>
                  <input
                    id="xferTerms"
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.NOTE_MAX}
                    value={xferTerms}
                    onChange={(e) => setXferTerms(e.target.value)}
                    placeholder="e.g. You cook Friday dinner, I pay 50 QRK"
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory placeholder:text-stone-dim"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 bg-gold text-obsidian text-sm font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-60"
                >
                  {busy ? 'Submitting…' : 'Offer transfer'}
                </button>
              </>
            )}
          </form>

          <div className="lg:col-span-5 border border-line bg-panel rounded-xl p-6 space-y-4">
            <h3 className="font-serif text-2xl text-gold-bright">Transfer summary</h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between gap-2 pb-2 border-b border-line/60">
                <span className="text-stone">Debited from you</span>
                <span className="font-mono tabular-nums text-ivory">
                  <CurrencyValue plk={xferAmtPlk} />
                </span>
              </div>
              <div className="flex justify-between gap-2 pb-2 border-b border-line/60">
                <span className="text-stone">Burn fee ({household.feeXfer}%)</span>
                <span className="font-mono tabular-nums text-terracotta">
                  <CurrencyValue plk={xferFeePlk} prefix="−" />
                </span>
              </div>
              <div className="flex justify-between gap-2 pt-1">
                <span className="font-medium text-ivory">Recipient receives</span>
                <span className="font-serif text-2xl tabular-nums text-gold-bright">
                  <CurrencyValue plk={xferNetPlk} />
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Reward Modal */}
      {selectedReward && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setSelectedReward(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-md border border-line-strong bg-panel rounded-xl p-5 sm:p-6 max-h-[88dvh] overflow-y-auto overscroll-contain">
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <p className="text-xs text-gold uppercase tracking-wider mb-1">Confirm Redemption</p>
                <h2 className="font-serif text-3xl text-gold-bright">{selectedReward.title}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReward(null)}
                className="p-1.5 text-stone hover:text-ivory cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-stone mb-4">
              Cost:{' '}
              <span className="font-mono text-gold-bright tabular-nums">
                <CurrencyValue plk={selectedReward.costPlk} />
              </span>
              {selectedReward.cashBackedCents > 0 ? (
                <>
                  {' · '}
                  <CurrencyValue cents={selectedReward.cashBackedCents} /> funded from pool
                </>
              ) : (
                ' · Household perk'
              )}
            </p>
            <form onSubmit={handleRedeemReward} className="space-y-4">
              <div>
                <label htmlFor="rwdNote" className="block text-xs text-stone mb-1.5">
                  Note or preferred timing (optional)
                </label>
                <input
                  id="rwdNote"
                  type="text"
                  maxLength={SCHEMA_LIMITS.NOTE_MAX}
                  value={rewardNote}
                  onChange={(e) => setRewardNote(e.target.value)}
                  placeholder="e.g. Friday evening please"
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory placeholder:text-stone-dim"
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setSelectedReward(null)}
                  className="px-4 py-2 text-sm text-stone hover:text-ivory cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 bg-gold text-obsidian text-sm font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-60"
                >
                  {busy ? 'Submitting…' : 'Confirm request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
