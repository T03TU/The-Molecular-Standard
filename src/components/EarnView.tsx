import { useMemo, useState, type FormEvent } from 'react';
import { ImagePlus, Search, X } from 'lucide-react';
import {
  calculateRateTaskReward,
  formatQty,
  formatTaskRate,
  isRateTask,
  shrinkProofImage,
  todayDateStr,
} from '../lib/economy';
import { CurrencyValue } from './CurrencyValue';
import { friendlyFirestoreMessage } from '../lib/firebase';
import { submitEarnClaim } from '../lib/householdService';
import type {
  DerivedEconomy,
  Household,
  HouseholdMember,
  HouseholdTask,
  LedgerTransaction,
} from '../types';
import { SCHEMA_LIMITS } from '../types';

interface EarnViewProps {
  household: Household;
  currentMember: HouseholdMember;
  members: HouseholdMember[];
  economy: DerivedEconomy;
  tasks: HouseholdTask[];
  transactions: LedgerTransaction[];
  notify: (msg: string, tone?: 'gold' | 'error' | 'sage') => void;
}

export function EarnView({
  household,
  currentMember,
  members,
  economy,
  tasks,
  transactions,
  notify,
}: EarnViewProps) {
  const activeTasks = useMemo(() => tasks.filter((t) => t.active), [tasks]);
  const [search, setSearch] = useState('');
  const [cadence, setCadence] = useState<'all' | 'day' | 'any'>('all');
  const [selectedTask, setSelectedTask] = useState<HouseholdTask | null>(null);

  const [date, setDate] = useState(todayDateStr());
  const [quantity, setQuantity] = useState('1');
  const [note, setNote] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [photoData, setPhotoData] = useState('');
  const [photoLoading, setPhotoLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const selectedIsRate = selectedTask ? isRateTask(selectedTask) : false;
  const parsedQty = Number(quantity);
  const rateCalc = useMemo(() => {
    if (!selectedTask || !selectedIsRate) return null;
    return calculateRateTaskReward(selectedTask, parsedQty, economy.rateCentsPerPlk);
  }, [selectedTask, selectedIsRate, parsedQty, economy.rateCentsPerPlk]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeTasks.filter((t) => {
      if (cadence !== 'all' && t.limit !== cadence) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.proof.toLowerCase().includes(q)
      );
    });
  }, [activeTasks, search, cadence]);

  function isClaimedToday(task: HouseholdTask, targetDate: string): boolean {
    if (task.limit !== 'day') return false;
    return transactions.some(
      (tx) =>
        tx.type === 'earn' &&
        tx.by === currentMember.uid &&
        tx.taskId === task.id &&
        tx.date === targetDate &&
        (tx.status === 'pending' || tx.status === 'approved')
    );
  }

  async function handlePhotoChange(file: File | undefined) {
    if (!file) {
      setPhotoData('');
      return;
    }
    setPhotoLoading(true);
    try {
      const compressed = await shrinkProofImage(file);
      if (!compressed) {
        notify('Could not compress that image below 80 KB. Please add a note or link instead.', 'error');
      } else {
        setPhotoData(compressed);
      }
    } finally {
      setPhotoLoading(false);
    }
  }

  function openClaim(task: HouseholdTask) {
    setSelectedTask(task);
    setDate(todayDateStr());
    setQuantity('1');
    setNote('');
    setProofUrl('');
    setPhotoData('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedTask) return;
    if (date > todayDateStr()) {
      notify('You cannot claim a task in the future.', 'error');
      return;
    }
    if (selectedIsRate && (!rateCalc || !rateCalc.valid)) {
      notify(rateCalc?.error || 'Enter a valid quantity before submitting.', 'error');
      return;
    }
    if (!note.trim() && !proofUrl.trim() && !photoData) {
      notify('Add a proof note, link, or photo before submitting.', 'error');
      return;
    }
    if (isClaimedToday(selectedTask, date)) {
      notify('You have already claimed this daily task for that date.', 'error');
      return;
    }
    setBusy(true);
    try {
      await submitEarnClaim(
        household.id,
        currentMember,
        selectedTask,
        date,
        note,
        proofUrl,
        photoData,
        { household, members },
        selectedIsRate
          ? { quantity: parsedQty, rateCentsPerPlk: economy.rateCentsPerPlk }
          : undefined
      );
      notify(`Claim submitted for ${selectedTask.name}. Waiting for Admin approval.`, 'sage');
      setSelectedTask(null);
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
            Earn Tokens
          </p>
          <h1 className="font-serif text-4xl text-gold-bright">Habits &amp; Milestones</h1>
          <p className="text-sm text-stone mt-1">
            Select a completed task, attach proof of work, and submit it for Admin sign-off.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full sm:w-auto">
          <div className="relative w-full sm:w-56">
            <Search className="w-4 h-4 text-stone-dim absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks…"
              className="w-full bg-panel border border-line rounded-lg pl-9 pr-3 py-2 text-sm text-ivory placeholder:text-stone-dim"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-panel border border-line rounded-lg">
            {([
              ['all', 'All'],
              ['day', 'Daily'],
              ['any', 'Milestones'],
            ] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setCadence(val)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  cadence === val ? 'bg-gold text-obsidian' : 'text-stone hover:text-ivory'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="border border-line bg-panel rounded-xl px-6 py-10 text-center text-sm text-stone">
          No tasks match your filter. Admins can add new tasks inside Settings.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((task) => {
            const doneToday = isClaimedToday(task, todayDateStr());
            const rateBased = isRateTask(task);
            return (
              <div
                key={task.id}
                className="border border-line bg-panel rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-line-strong transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="font-serif text-2xl text-gold-bright leading-snug">
                      {task.name}
                    </h2>
                    <span className="font-mono text-sm text-gold tabular-nums whitespace-nowrap shrink-0">
                      {rateBased ? `+${formatTaskRate(task)}` : <CurrencyValue plk={task.amt} prefix="+" />}
                    </span>
                  </div>
                  <p className="text-xs text-stone-dim">
                    {task.category} · {task.limit === 'day' ? 'Once a day' : 'Each time achieved'}
                    {rateBased && task.maxQty && task.maxQty > 0
                      ? ` · Max ${formatQty(task.maxQty)} ${task.rateUnit}`
                      : ''}
                  </p>
                  <p className="text-sm text-stone">
                    Proof: {task.proof}
                  </p>
                </div>

                <div className="pt-3 border-t border-line flex items-center justify-between gap-3">
                  {doneToday ? (
                    <span className="text-xs text-sage">Already logged today</span>
                  ) : (
                    <span className="text-xs text-stone-dim">Ready to claim</span>
                  )}
                  <button
                    type="button"
                    onClick={() => openClaim(task)}
                    className="px-4 py-2 bg-panel-elevated border border-line-strong text-gold-bright text-xs font-medium rounded-lg hover:bg-gold hover:text-obsidian transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {doneToday ? 'Log another date' : 'Claim reward'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Claim Drawer / Modal */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setSelectedTask(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-lg border border-line-strong bg-panel rounded-xl p-5 sm:p-7 max-h-[88dvh] overflow-y-auto overscroll-contain">
            <div className="flex items-start justify-between gap-4 mb-5">
              <div>
                <p className="text-xs text-gold uppercase tracking-wider mb-1">Submit Claim</p>
                <h2 className="font-serif text-3xl text-gold-bright">{selectedTask.name}</h2>
                <p className="text-xs text-stone font-mono tabular-nums mt-1">
                  {selectedIsRate ? (
                    <>Rate: +{formatTaskRate(selectedTask)}</>
                  ) : (
                    <>Reward: <CurrencyValue plk={selectedTask.amt} prefix="+" /></>
                  )}{' '}
                  · Expected proof: {selectedTask.proof}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTask(null)}
                className="p-1.5 text-stone hover:text-ivory cursor-pointer"
                aria-label="Close claim form"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {selectedIsRate && (
                <div className="border border-line bg-obsidian/70 rounded-lg p-4 space-y-3">
                  <div>
                    <div className="flex items-baseline justify-between gap-2 mb-1.5">
                      <label htmlFor="claimQty" className="text-xs text-stone">
                        Quantity completed ({selectedTask.rateUnit})
                      </label>
                      {selectedTask.maxQty && selectedTask.maxQty > 0 ? (
                        <span className="text-[11px] font-mono tabular-nums text-stone-dim">
                          Max {formatQty(selectedTask.maxQty)} {selectedTask.rateUnit}
                        </span>
                      ) : null}
                    </div>
                    <input
                      id="claimQty"
                      type="number"
                      step="any"
                      min="0.0001"
                      max={
                        selectedTask.maxQty && selectedTask.maxQty > 0
                          ? selectedTask.maxQty
                          : SCHEMA_LIMITS.TASK_QTY_MAX
                      }
                      required
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      placeholder="e.g. 3.5"
                      className="w-full bg-panel border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory font-mono tabular-nums"
                    />
                  </div>
                  {rateCalc && rateCalc.valid ? (
                    <div className="pt-2 border-t border-line flex items-baseline justify-between gap-3">
                      <span className="text-xs font-mono tabular-nums text-stone break-words">
                        {rateCalc.formulaText}
                      </span>
                      <span className="text-sm font-mono font-semibold tabular-nums text-gold-bright whitespace-nowrap shrink-0">
                        <CurrencyValue plk={rateCalc.plk} prefix="+" />
                      </span>
                    </div>
                  ) : rateCalc ? (
                    <p className="text-xs text-terracotta leading-relaxed">{rateCalc.error}</p>
                  ) : null}
                </div>
              )}

              <div>
                <label htmlFor="claimDate" className="block text-xs text-stone mb-1.5">
                  Date completed
                </label>
                <input
                  id="claimDate"
                  type="date"
                  required
                  max={todayDateStr()}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory font-mono tabular-nums"
                />
                {isClaimedToday(selectedTask, date) && (
                  <p className="text-xs text-terracotta mt-1">
                    Already claimed for {date}. Choose a different date.
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="claimNote" className="block text-xs text-stone mb-1.5">
                  Proof note
                </label>
                <textarea
                  id="claimNote"
                  rows={3}
                  maxLength={SCHEMA_LIMITS.NOTE_MAX}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Describe your completion, reading takeaway, or workout detail…"
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory placeholder:text-stone-dim resize-none"
                />
              </div>

              <div>
                <label htmlFor="claimUrl" className="block text-xs text-stone mb-1.5">
                  Link (optional)
                </label>
                <input
                  id="claimUrl"
                  type="url"
                  maxLength={SCHEMA_LIMITS.PROOF_URL_MAX}
                  value={proofUrl}
                  onChange={(e) => setProofUrl(e.target.value)}
                  placeholder="https://…"
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory placeholder:text-stone-dim"
                />
              </div>

              <div>
                <span className="block text-xs text-stone mb-1.5">
                  Photo proof (optional, compressed for cloud storage)
                </span>
                <label className="flex items-center gap-2.5 px-4 py-2.5 border border-dashed border-line-strong rounded-lg text-xs text-stone hover:text-gold-bright hover:border-gold cursor-pointer transition-colors">
                  <ImagePlus className="w-4 h-4 shrink-0" />
                  <span>
                    {photoLoading
                      ? 'Compressing photo…'
                      : photoData
                      ? 'Photo attached (click to replace)'
                      : 'Choose image file'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => handlePhotoChange(e.target.files?.[0])}
                  />
                </label>
                {photoData && (
                  <div className="mt-2 flex items-start gap-3">
                    <img
                      src={photoData}
                      alt="Compressed proof preview"
                      className="max-h-24 rounded-lg border border-line object-cover"
                    />
                    <button
                      type="button"
                      onClick={() => setPhotoData('')}
                      className="text-xs text-terracotta hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedTask(null)}
                  className="px-4 py-2 text-sm text-stone hover:text-ivory cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    busy ||
                    photoLoading ||
                    isClaimedToday(selectedTask, date) ||
                    (selectedIsRate && (!rateCalc || !rateCalc.valid))
                  }
                  className="px-5 py-2.5 bg-gold text-obsidian text-sm font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Submitting…' : 'Submit claim'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
