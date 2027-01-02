import type {
  DerivedEconomy,
  Household,
  HouseholdMember,
  HouseholdTask,
  LedgerTransaction,
  PaydayFrequency,
  TaskLimit,
} from '../types';
import { SCHEMA_LIMITS } from '../types';
import { secureRandomString } from './crypto';

/** Base denomination constants (matches the original Molecular Standard HTML) */
export const PLK_PER_QRK = 100;
export const QRK_PER_NCL = 100;
export const PLK_PER_NCL = PLK_PER_QRK * QRK_PER_NCL; // 10,000 PLK
export const NCL_PER_ATM = 100;
export const ATM_PER_MOL = 100;

export const DEFAULT_TARGET_QRK = 3500;
export const DEFAULT_TARGET_PLK = DEFAULT_TARGET_QRK * PLK_PER_QRK; // 350,000 PLK
export const DEFAULT_FEE_CASH = 5;
export const DEFAULT_FEE_XFER = 2;
export const DEFAULT_SWEEP_PCT = 50;

export const PAYDAY_FREQUENCY_OPTIONS: ReadonlyArray<{
  value: PaydayFrequency;
  label: string;
  intervalLabel: string;
  placeholder: string;
}> = [
  {
    value: 'weekly',
    label: 'Weekly',
    intervalLabel: 'Every 7 days',
    placeholder: 'e.g. Weekly pay cycle',
  },
  {
    value: 'fortnightly',
    label: 'Fortnightly',
    intervalLabel: 'Every 14 days',
    placeholder: 'e.g. Fortnightly pay cycle',
  },
  {
    value: 'monthly',
    label: 'Monthly',
    intervalLabel: 'Every calendar month',
    placeholder: 'e.g. Monthly pay cycle',
  },
];

export function formatPaydayFrequency(freq?: PaydayFrequency): string {
  const match = PAYDAY_FREQUENCY_OPTIONS.find((opt) => opt.value === freq);
  return match ? match.label : 'Not set';
}

export function getPaydayOption(freq?: PaydayFrequency) {
  return PAYDAY_FREQUENCY_OPTIONS.find((opt) => opt.value === freq) ?? null;
}

/** Add days or calendar months safely without timezone drift (YYYY-MM-DD -> YYYY-MM-DD). */
export function computeNextPaydayDate(lastDateStr: string, frequency: PaydayFrequency): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lastDateStr)) return '';
  const [y, m, d] = lastDateStr.split('-').map(Number);
  if (frequency === 'weekly' || frequency === 'fortnightly') {
    const dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCDate(dt.getUTCDate() + (frequency === 'weekly' ? 7 : 14));
    return dt.toISOString().slice(0, 10);
  }
  // Monthly: advance 1 calendar month and clamp day to end of target month
  const totalMonths = y * 12 + (m - 1) + 1;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonthIdx = totalMonths % 12; // 0..11
  const lastDayOfNextMonth = new Date(Date.UTC(nextYear, nextMonthIdx + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, lastDayOfNextMonth);
  const dt = new Date(Date.UTC(nextYear, nextMonthIdx, clampedDay));
  return dt.toISOString().slice(0, 10);
}

export interface CurrentPayCycleSummary {
  lastCloseTx: LedgerTransaction | null;
  lastPoolResetTx: LedgerTransaction | null;
  cycleStartDate: string | null;
  cycleDeposits: LedgerTransaction[];
  cycleAdhoc: LedgerTransaction[];
  paydayTotalCents: number;
  adhocTotalCents: number;
  totalAddedCents: number;
  lastPaydayTx: LedgerTransaction | null;
  nextPaydayDate: string;
}

export function deriveCurrentCycle(
  household: Household,
  transactions: LedgerTransaction[]
): CurrentPayCycleSummary {
  const approved = transactions
    .filter((t) => t.status === 'approved')
    .slice()
    .sort((a, b) => txTimeMs(a) - txTimeMs(b) || a.id.localeCompare(b.id));

  let lastCloseIdx = -1;
  let lastPoolResetTx: LedgerTransaction | null = null;
  let lastPaydayTx: LedgerTransaction | null = null;
  for (let i = 0; i < approved.length; i++) {
    const t = approved[i];
    if (t.type === 'close') lastCloseIdx = i;
    if (t.type === 'pool_reset') lastPoolResetTx = t;
    if (t.type === 'deposit') lastPaydayTx = t;
  }

  const lastCloseTx = lastCloseIdx >= 0 ? approved[lastCloseIdx] : null;
  const cycleTxs = lastCloseIdx >= 0 ? approved.slice(lastCloseIdx + 1) : approved;

  const cycleDeposits = cycleTxs.filter((t) => t.type === 'deposit').reverse();
  const cycleAdhoc = cycleTxs.filter((t) => t.type === 'adhoc').reverse();

  const paydayTotalCents = cycleDeposits.reduce((sum, t) => sum + t.leftCents, 0);
  const adhocTotalCents = cycleAdhoc.reduce((sum, t) => sum + t.leftCents, 0);

  const nextPaydayDate =
    household.paydayFrequency && lastPaydayTx?.date
      ? computeNextPaydayDate(lastPaydayTx.date, household.paydayFrequency)
      : '';

  return {
    lastCloseTx,
    lastPoolResetTx,
    cycleStartDate: lastCloseTx?.date ?? null,
    cycleDeposits,
    cycleAdhoc,
    paydayTotalCents,
    adhocTotalCents,
    totalAddedCents: paydayTotalCents + adhocTotalCents,
    lastPaydayTx,
    nextPaydayDate,
  };
}

export const MEMBER_COLORS = [
  { name: 'Amber Gold', hex: '#b58428' },
  { name: 'Slate Blue', hex: '#4f82b8' },
  { name: 'Sage Mist', hex: '#6f9f7d' },
  { name: 'Muted Copper', hex: '#b36b58' },
  { name: 'Steel Teal', hex: '#4f8e94' },
  { name: 'Warm Plum', hex: '#8c6b8e' },
  { name: 'Olive Brass', hex: '#8f8b49' },
  { name: 'Ash Silver', hex: '#8a867c' },
] as const;

export interface DefaultTaskSeed {
  name: string;
  qrk: number;
  limit: TaskLimit;
  proof: string;
  category: string;
}

export const DEFAULT_TASKS: DefaultTaskSeed[] = [
  { name: 'Gym session', qrk: 60, limit: 'day', proof: 'Photo or gym check-in', category: 'Fitness' },
  { name: 'Drink 2 L of water', qrk: 15, limit: 'day', proof: 'Photo of bottle or tracker', category: 'Health' },
  { name: 'Run or walk 5 km', qrk: 50, limit: 'day', proof: 'Fitness app screenshot', category: 'Fitness' },
  { name: 'Bible reading', qrk: 25, limit: 'day', proof: 'Passage and one takeaway', category: 'Growth' },
  { name: 'Read 20 pages of a book', qrk: 20, limit: 'day', proof: 'Page number and a summary line', category: 'Growth' },
  { name: 'Finish a book', qrk: 200, limit: 'any', proof: 'Short review', category: 'Milestone' },
  { name: '50 km run/walk in a month', qrk: 500, limit: 'any', proof: 'Monthly app total', category: 'Milestone' },
  { name: 'Reach a shared savings goal', qrk: 1000, limit: 'any', proof: 'Bank balance screenshot', category: 'Finance' },
];

export interface DefaultRewardSeed {
  title: string;
  description: string;
  costQrk: number;
  category: string;
  cashBackedNzd: number;
}

export const DEFAULT_REWARDS: DefaultRewardSeed[] = [
  {
    title: 'Dinner choice & cooking pass',
    description: 'Pick tonight’s dinner menu and skip cooking and dishes.',
    costQrk: 120,
    category: 'Home Perk',
    cashBackedNzd: 0,
  },
  {
    title: 'Movie night veto',
    description: 'Full selection rights for a household movie night with snacks.',
    costQrk: 80,
    category: 'Experience',
    cashBackedNzd: 0,
  },
  {
    title: 'Weekend sleep-in morning',
    description: 'Uninterrupted sleep-in morning while the household handles chores.',
    costQrk: 150,
    category: 'Rest',
    cashBackedNzd: 0,
  },
  {
    title: 'Specialty coffee treat',
    description: 'A coffee and pastry outing funded directly from the reward pool.',
    costQrk: 100,
    category: 'Treats',
    cashBackedNzd: 12,
  },
];

/** Exact supply base formula from The Molecular Standard */
export function supplyBase(supplyPlk: number, targetPlk: number, redeemedPlk: number): number {
  return Math.max(supplyPlk, targetPlk - redeemedPlk, targetPlk * 0.25);
}

/** Exact time order for replaying ledger entries deterministically */
function txTimeMs(t: LedgerTransaction): number {
  const src = t.decidedAt ?? t.createdAt;
  if (src === null) return Number.MAX_SAFE_INTEGER;
  if (!src) return 0;
  if (typeof (src as { toMillis?: () => number }).toMillis === 'function') {
    return (src as { toMillis: () => number }).toMillis();
  }
  return 0;
}

/** Replay approved transactions into live pool, vault, balances, and exchange rate */
export function deriveEconomy(
  household: Household,
  members: HouseholdMember[],
  transactions: LedgerTransaction[]
): DerivedEconomy {
  const balances: Record<string, number> = {};
  const pendingOutflows: Record<string, number> = {};
  members.forEach((m) => {
    balances[m.uid] = 0;
    pendingOutflows[m.uid] = 0;
  });

  let poolCents = 0;
  let vaultCents = 0;
  let redeemedPlk = 0;
  let pendingVaultCents = 0;

  const approved = transactions
    .filter((t) => t.status === 'approved')
    .slice()
    .sort((a, b) => txTimeMs(a) - txTimeMs(b) || a.id.localeCompare(b.id));

  for (const t of approved) {
    if (balances[t.by] === undefined) balances[t.by] = 0;
    if (t.targetUid && balances[t.targetUid] === undefined) balances[t.targetUid] = 0;

    switch (t.type) {
      case 'deposit':
      case 'adhoc':
        poolCents += t.leftCents;
        break;
      case 'earn':
        balances[t.by] += t.amt;
        break;
      case 'cashout':
        balances[t.by] -= t.amt;
        redeemedPlk += t.amt;
        poolCents -= t.netCents;
        break;
      case 'reward':
        balances[t.by] -= t.amt;
        redeemedPlk += t.amt;
        if (t.netCents > 0) poolCents -= t.netCents;
        break;
      case 'transfer':
        balances[t.by] -= t.amt;
        if (t.targetUid) {
          balances[t.targetUid] += Math.max(0, t.amt - t.feePlk);
        }
        redeemedPlk += t.feePlk;
        break;
      case 'close':
        poolCents -= t.sweptCents;
        vaultCents += t.sweptCents;
        redeemedPlk = 0;
        break;
      case 'vault':
        vaultCents -= t.vaultCents;
        break;
      case 'pool_reset':
        // Clears only the currency pool to $0.00; earned balances, vault, and redeemedPlk stay intact.
        poolCents = 0;
        break;
      case 'rule':
        break;
    }
  }

  for (const t of transactions) {
    if (t.status !== 'pending') continue;
    if (t.type === 'cashout' || t.type === 'reward' || t.type === 'transfer') {
      pendingOutflows[t.by] = (pendingOutflows[t.by] ?? 0) + t.amt;
    }
    if (t.type === 'vault') {
      pendingVaultCents += t.vaultCents;
    }
  }

  const supplyPlk = Object.values(balances).reduce((sum, b) => sum + b, 0);
  const basePlk = supplyBase(supplyPlk, household.target, redeemedPlk);
  const rateCentsPerPlk = basePlk > 0 ? poolCents / basePlk : 0;
  const nclValueCents = Math.floor(rateCentsPerPlk * PLK_PER_NCL);
  const unclaimedPoolCents = poolCents - supplyPlk * rateCentsPerPlk;
  const sweepableCents = Math.max(0, Math.floor((unclaimedPoolCents * household.sweep) / 100));
  const unclaimedPct = basePlk > 0 ? Math.max(0, 100 - (100 * supplyPlk) / basePlk) : 100;

  const memberShares = members.map((m) => {
    const balPlk = balances[m.uid] ?? 0;
    const pendingPlk = pendingOutflows[m.uid] ?? 0;
    return {
      uid: m.uid,
      displayName: m.displayName,
      colorIndex: m.colorIndex % MEMBER_COLORS.length,
      balPlk,
      availablePlk: Math.max(0, balPlk - pendingPlk),
      nzdCents: Math.floor(balPlk * rateCentsPerPlk),
      claimPct: basePlk > 0 ? Math.max(0, (100 * balPlk) / basePlk) : 0,
    };
  });

  const hasNegativeWarning =
    poolCents < 0 || vaultCents < 0 || Object.values(balances).some((b) => b < 0);

  return {
    poolCents,
    vaultCents,
    balances,
    pendingOutflows,
    pendingVaultCents,
    redeemedPlk,
    supplyPlk,
    basePlk,
    rateCentsPerPlk,
    nclValueCents,
    sweepableCents,
    unclaimedPct,
    memberShares,
    hasNegativeWarning,
  };
}

/** Quote exact net NZD payout and pool-retained fee for a cash-out in Plancks */
export function quoteCashout(
  rateCentsPerPlk: number,
  feeCashPct: number,
  amtPlk: number
): { grossCents: number; netCents: number; feeCents: number } {
  const safeAmt = Math.max(0, amtPlk);
  const gross = safeAmt * rateCentsPerPlk;
  const grossCents = Math.round(gross);
  const netCents = Math.floor(gross * (1 - feeCashPct / 100));
  const feeCents = Math.max(0, grossCents - netCents);
  return { grossCents, netCents, feeCents };
}

export function formatNzd(cents: number): string {
  const sign = cents < 0 ? '−' : '';
  const abs = Math.abs(cents) / 100;
  return (
    sign +
    '$' +
    abs.toLocaleString('en-NZ', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

export function formatQrk(plk: number, includeUnit = true): string {
  const num = (plk / PLK_PER_QRK).toLocaleString('en-NZ', {
    maximumFractionDigits: 2,
  });
  return includeUnit ? `${num} QRK` : num;
}

export function formatShortDate(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-NZ', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function todayDateStr(): string {
  const d = new Date();
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function makeId(prefix = 'id'): string {
  const rnd = secureRandomString(10, 'abcdefghijklmnopqrstuvwxyz0123456789');
  return `${prefix}-${Date.now().toString(36)}-${rnd}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function generateInviteCode(len = 8): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return secureRandomString(len, chars);
}

export function getMemberColor(colorIndex: number): string {
  return MEMBER_COLORS[Math.abs(colorIndex) % MEMBER_COLORS.length].hex;
}

/** Compress proof photo tightly so base64 stays safely under Firestore 80KB field cap */
export function shrinkProofImage(file: File): Promise<string> {
  return new Promise((resolve) => {
    if (!file || !file.type.startsWith('image/')) {
      resolve('');
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const maxDim = 360;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(img.width * scale));
      cv.height = Math.max(1, Math.round(img.height * scale));
      const ctx = cv.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        resolve('');
        return;
      }
      ctx.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      let quality = 0.55;
      let data = cv.toDataURL('image/jpeg', quality);
      while (data.length > SCHEMA_LIMITS.PHOTO_DATA_MAX - 1000 && quality > 0.2) {
        quality -= 0.1;
        data = cv.toDataURL('image/jpeg', quality);
      }
      if (data.length > SCHEMA_LIMITS.PHOTO_DATA_MAX) {
        resolve('');
      } else {
        resolve(data);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve('');
    };
    img.src = url;
  });
}

export function sanitizeStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

/** True when a task uses per-unit rate-based calculation instead of a fixed amount. */
export function isRateTask(task: HouseholdTask): boolean {
  return (
    task.rewardMode === 'rate' &&
    (task.rateCurrency === 'qrk' || task.rateCurrency === 'nzd') &&
    typeof task.rateValue === 'number' &&
    task.rateValue > 0 &&
    Boolean(task.rateUnit && task.rateUnit.trim().length > 0)
  );
}

export function formatQty(qty: number): string {
  if (!Number.isFinite(qty)) return '0';
  return qty.toLocaleString('en-NZ', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 4,
  });
}

export function formatRateUnitValue(
  rateCurrency: 'qrk' | 'nzd',
  rateValue: number,
  rateUnit: string
): string {
  const unit = rateUnit.trim() || 'unit';
  if (rateCurrency === 'nzd') {
    return `${formatNzd(rateValue)} / ${unit}`;
  }
  return `${formatQrk(rateValue)} / ${unit}`;
}

export function formatTaskRate(task: HouseholdTask): string {
  if (!isRateTask(task) || !task.rateCurrency || !task.rateValue || !task.rateUnit) {
    return formatQrk(task.amt);
  }
  return formatRateUnitValue(task.rateCurrency, task.rateValue, task.rateUnit);
}

export interface RateCalculationResult {
  valid: boolean;
  error: string;
  plk: number;
  nzdCents: number;
  formulaText: string;
}

export function calculateRateTaskReward(
  task: HouseholdTask,
  rawQuantity: number,
  rateCentsPerPlk: number
): RateCalculationResult {
  const unit = (task.rateUnit || 'unit').trim();
  const rateCurrency = task.rateCurrency === 'nzd' ? 'nzd' : 'qrk';
  const rateValue = task.rateValue ?? 0;
  const maxQty = task.maxQty ?? 0;

  if (!isRateTask(task)) {
    return {
      valid: false,
      error: 'This task does not have a valid rate configured.',
      plk: 0,
      nzdCents: 0,
      formulaText: '',
    };
  }
  if (!Number.isFinite(rawQuantity) || rawQuantity <= 0) {
    return {
      valid: false,
      error: `Enter a quantity greater than 0 (${unit}).`,
      plk: 0,
      nzdCents: 0,
      formulaText: '',
    };
  }
  if (rawQuantity > SCHEMA_LIMITS.TASK_QTY_MAX) {
    return {
      valid: false,
      error: `Quantity cannot exceed ${formatQty(SCHEMA_LIMITS.TASK_QTY_MAX)} ${unit}.`,
      plk: 0,
      nzdCents: 0,
      formulaText: '',
    };
  }
  if (maxQty > 0 && rawQuantity > maxQty) {
    return {
      valid: false,
      error: `Maximum allowed per claim is ${formatQty(maxQty)} ${unit}.`,
      plk: 0,
      nzdCents: 0,
      formulaText: '',
    };
  }

  if (rateCurrency === 'qrk') {
    const plk = Math.round(rateValue * rawQuantity);
    if (plk < 1) {
      return {
        valid: false,
        error: 'Quantity is too small — reward rounds below 0.01 QRK.',
        plk: 0,
        nzdCents: 0,
        formulaText: '',
      };
    }
    if (plk > SCHEMA_LIMITS.TASK_RATE_NZD_CENTS_MAX) {
      return {
        valid: false,
        error: 'Calculated reward exceeds the maximum ledger limit.',
        plk: 0,
        nzdCents: 0,
        formulaText: '',
      };
    }
    const nzdCents = Math.floor(plk * rateCentsPerPlk);
    return {
      valid: true,
      error: '',
      plk,
      nzdCents,
      formulaText: `${formatQty(rawQuantity)} ${unit} × ${formatQrk(rateValue)}/${unit} = ${formatQrk(plk)}`,
    };
  }

  // NZD-denominated rate: compute exact NZD cents, convert to integer Plancks at current exchange rate
  const nzdCents = Math.round(rateValue * rawQuantity);
  if (nzdCents < 1) {
    return {
      valid: false,
      error: 'Quantity is too small — reward rounds below $0.01.',
      plk: 0,
      nzdCents: 0,
      formulaText: '',
    };
  }
  if (nzdCents > SCHEMA_LIMITS.TASK_RATE_NZD_CENTS_MAX) {
    return {
      valid: false,
      error: 'Calculated NZD value exceeds the maximum ledger limit.',
      plk: 0,
      nzdCents: 0,
      formulaText: '',
    };
  }
  if (!Number.isFinite(rateCentsPerPlk) || rateCentsPerPlk <= 0) {
    return {
      valid: false,
      error:
        'The reward pool is currently $0.00, so NZD rates cannot be converted to tokens yet. Ask an Admin to record a pay day deposit first.',
      plk: 0,
      nzdCents,
      formulaText: `${formatQty(rawQuantity)} ${unit} × ${formatNzd(rateValue)}/${unit} = ${formatNzd(nzdCents)}`,
    };
  }
  const plk = Math.round(nzdCents / rateCentsPerPlk);
  if (plk < 1) {
    return {
      valid: false,
      error: 'Converted token reward is below 0.01 QRK. Increase the quantity.',
      plk: 0,
      nzdCents,
      formulaText: '',
    };
  }
  if (plk > SCHEMA_LIMITS.TASK_RATE_NZD_CENTS_MAX) {
    return {
      valid: false,
      error: 'Converted token reward exceeds the maximum ledger limit.',
      plk: 0,
      nzdCents,
      formulaText: '',
    };
  }
  return {
    valid: true,
    error: '',
    plk,
    nzdCents,
    formulaText: `${formatQty(rawQuantity)} ${unit} × ${formatNzd(rateValue)}/${unit} = ${formatNzd(nzdCents)} ≈ ${formatQrk(plk)}`,
  };
}

/** Human-readable calculation summary for rate-based earn ledger entries. */
export function formatTxRateBreakdown(tx: LedgerTransaction): string | null {
  if (tx.type !== 'earn') return null;
  if (!tx.quantity || tx.quantity <= 0) return null;
  if (!tx.rateCurrency || !tx.rateValue || !tx.rateUnit) return null;
  const unit = tx.rateUnit.trim();
  const rateText = formatRateUnitValue(tx.rateCurrency, tx.rateValue, unit);
  if (tx.rateCurrency === 'nzd' && tx.rateNzdCents && tx.rateNzdCents > 0) {
    return `${formatQty(tx.quantity)} ${unit} × ${rateText} = ${formatNzd(tx.rateNzdCents)}`;
  }
  return `${formatQty(tx.quantity)} ${unit} × ${rateText}`;
}

