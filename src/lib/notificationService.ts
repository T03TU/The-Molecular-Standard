import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  PLK_PER_NCL,
  PLK_PER_QRK,
  computeNextPaydayDate,
  deriveCurrentCycle,
  formatNzd,
  formatPaydayFrequency,
  formatQrk,
  formatShortDate,
  sanitizeStr,
  todayDateStr,
} from './economy';
import { hashLocalKey } from './crypto';
import { OperationType, db, handleFirestoreError } from './firebase';
import type {
  AppNotification,
  AppView,
  DerivedEconomy,
  ExchangeRatePair,
  Household,
  HouseholdGoal,
  HouseholdMember,
  LedgerTransaction,
  NotificationActionStatus,
  NotificationCategory,
  NotificationPreferenceKey,
  NotificationPreferences,
  NotificationPriority,
  NotificationPrioritySetting,
  NotificationReferenceType,
  NotificationType,
} from '../types';
import { SCHEMA_LIMITS } from '../types';

export const NOTIFICATION_CATEGORY_LABELS: Record<'all' | NotificationCategory, string> = {
  all: 'All categories',
  goals: 'Goals',
  treasury: 'Treasury',
  approvals: 'Transactions & Approvals',
  exchange_rates: 'Exchange Rates',
  claims: 'Claims',
  system: 'System',
};

export const NOTIFICATION_PRIORITY_RANK: Record<NotificationPriority, number> = {
  critical: 4,
  high: 3,
  normal: 2,
  low: 1,
};

export const NOTIFICATION_PREF_META: ReadonlyArray<{
  key: NotificationPreferenceKey;
  label: string;
  description: string;
  group: NotificationCategory;
}> = [
  {
    key: 'personalGoalReminder',
    label: 'Personal Goal Reminders',
    description: 'Upcoming due-date reminders for your own active goals.',
    group: 'goals',
  },
  {
    key: 'sharedGoalReminder',
    label: 'Shared Goal Reminders',
    description: 'Due-date reminders for shared household goals.',
    group: 'goals',
  },
  {
    key: 'paydayReminder',
    label: 'Payday Reminders',
    description: 'Alerts when your scheduled or custom payday is approaching or due.',
    group: 'treasury',
  },
  {
    key: 'treasuryIncome',
    label: 'Treasury Income Activity',
    description: 'When another member records a pay day or ad-hoc income deposit.',
    group: 'treasury',
  },
  {
    key: 'transactionApproval',
    label: 'Transaction Approvals',
    description: 'Cash-outs, reward redemptions, and transfers awaiting review.',
    group: 'approvals',
  },
  {
    key: 'taskApproval',
    label: 'Task & Goal Approvals',
    description: 'Shared tasks or goals awaiting your sign-off or status change.',
    group: 'approvals',
  },
  {
    key: 'exchangeRateUpdate',
    label: 'Exchange Rate Updates',
    description: 'Alerts when QRK/NZD or NCL/NZD moves beyond your threshold.',
    group: 'exchange_rates',
  },
  {
    key: 'newClaim',
    label: 'New Claims',
    description: 'When a household member submits a new task claim for review.',
    group: 'claims',
  },
  {
    key: 'claimStatusUpdate',
    label: 'Claim Status Updates',
    description: 'When your submitted claim is approved, declined, or updated.',
    group: 'claims',
  },
];

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  categoryPriorities: {
    personalGoalReminder: 'high',
    sharedGoalReminder: 'high',
    paydayReminder: 'high',
    treasuryIncome: 'normal',
    transactionApproval: 'critical',
    taskApproval: 'high',
    exchangeRateUpdate: 'low',
    newClaim: 'high',
    claimStatusUpdate: 'normal',
  },
  channels: {
    inApp: true,
    push: false,
    email: false,
  },
  goalReminderDays: [7, 3, 1, 0],
  paydayReminderDays: 2,
  customPaydayDays: 0,
  exchangeRate: {
    enabledPairs: ['NCL/NZD', 'QRK/NZD'],
    thresholdPct: 5,
    direction: 'both',
  },
  centre: {
    sortBy: 'priority',
    prioritiseImportant: true,
    groupLowPriority: true,
    separateCriticalHigh: true,
  },
  updatedAt: null,
};

export function mergeNotificationPreferences(
  raw?: Partial<NotificationPreferences> | null
): NotificationPreferences {
  if (!raw) {
    return {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      categoryPriorities: { ...DEFAULT_NOTIFICATION_PREFERENCES.categoryPriorities },
      channels: { ...DEFAULT_NOTIFICATION_PREFERENCES.channels },
      goalReminderDays: [...DEFAULT_NOTIFICATION_PREFERENCES.goalReminderDays],
      exchangeRate: {
        ...DEFAULT_NOTIFICATION_PREFERENCES.exchangeRate,
        enabledPairs: [...DEFAULT_NOTIFICATION_PREFERENCES.exchangeRate.enabledPairs],
      },
      centre: { ...DEFAULT_NOTIFICATION_PREFERENCES.centre },
    };
  }
  const validDays = Array.isArray(raw.goalReminderDays)
    ? raw.goalReminderDays.filter((d): d is number => [0, 1, 3, 7].includes(d)).slice(0, 4)
    : [...DEFAULT_NOTIFICATION_PREFERENCES.goalReminderDays];
  const validPairs = Array.isArray(raw.exchangeRate?.enabledPairs)
    ? raw.exchangeRate.enabledPairs.filter(
        (p): p is ExchangeRatePair => p === 'QRK/NZD' || p === 'NCL/NZD'
      )
    : [...DEFAULT_NOTIFICATION_PREFERENCES.exchangeRate.enabledPairs];

  return {
    categoryPriorities: {
      ...DEFAULT_NOTIFICATION_PREFERENCES.categoryPriorities,
      ...(raw.categoryPriorities ?? {}),
    },
    channels: {
      ...DEFAULT_NOTIFICATION_PREFERENCES.channels,
      ...(raw.channels ?? {}),
    },
    goalReminderDays: validDays,
    paydayReminderDays:
      typeof raw.paydayReminderDays === 'number'
        ? Math.max(0, Math.min(14, Math.round(raw.paydayReminderDays)))
        : DEFAULT_NOTIFICATION_PREFERENCES.paydayReminderDays,
    customPaydayDays:
      typeof raw.customPaydayDays === 'number'
        ? Math.max(0, Math.min(90, Math.round(raw.customPaydayDays)))
        : DEFAULT_NOTIFICATION_PREFERENCES.customPaydayDays,
    exchangeRate: {
      enabledPairs: validPairs,
      thresholdPct:
        typeof raw.exchangeRate?.thresholdPct === 'number'
          ? Math.max(0.1, Math.min(50, raw.exchangeRate.thresholdPct))
          : DEFAULT_NOTIFICATION_PREFERENCES.exchangeRate.thresholdPct,
      direction:
        raw.exchangeRate?.direction === 'increase' || raw.exchangeRate?.direction === 'decrease'
          ? raw.exchangeRate.direction
          : 'both',
    },
    centre: {
      sortBy: raw.centre?.sortBy === 'chronological' ? 'chronological' : 'priority',
      prioritiseImportant:
        typeof raw.centre?.prioritiseImportant === 'boolean'
          ? raw.centre.prioritiseImportant
          : DEFAULT_NOTIFICATION_PREFERENCES.centre.prioritiseImportant,
      groupLowPriority:
        typeof raw.centre?.groupLowPriority === 'boolean'
          ? raw.centre.groupLowPriority
          : DEFAULT_NOTIFICATION_PREFERENCES.centre.groupLowPriority,
      separateCriticalHigh:
        typeof raw.centre?.separateCriticalHigh === 'boolean'
          ? raw.centre.separateCriticalHigh
          : DEFAULT_NOTIFICATION_PREFERENCES.centre.separateCriticalHigh,
    },
    updatedAt: raw.updatedAt ?? null,
  };
}

export function getPrefKeyForType(type: NotificationType): NotificationPreferenceKey | null {
  switch (type) {
    case 'personal_goal_reminder':
      return 'personalGoalReminder';
    case 'shared_goal_reminder':
      return 'sharedGoalReminder';
    case 'goal_approval_needed':
    case 'goal_status_update':
    case 'task_approval':
      return 'taskApproval';
    case 'payday_reminder':
      return 'paydayReminder';
    case 'treasury_income':
      return 'treasuryIncome';
    case 'transaction_approval':
    case 'transaction_status_update':
      return 'transactionApproval';
    case 'exchange_rate_update':
      return 'exchangeRateUpdate';
    case 'new_claim':
      return 'newClaim';
    case 'claim_status_update':
      return 'claimStatusUpdate';
    case 'system':
      return null;
  }
}

/**
 * Resolve the user-configured priority for a notification.
 * Mandatory pending actions stay visible even if the user disables optional alerts.
 */
export function resolveNotificationPriority(
  n: Pick<AppNotification, 'notificationType' | 'priority' | 'requiresAction' | 'actionStatus'>,
  prefs: NotificationPreferences
): NotificationPrioritySetting {
  const key = getPrefKeyForType(n.notificationType);
  if (!key) return n.priority;
  const configured = prefs.categoryPriorities[key];
  if (configured === 'disabled' && n.requiresAction && n.actionStatus === 'pending') {
    return n.priority;
  }
  return configured;
}

export function isNotificationVisibleForUser(
  n: AppNotification,
  prefs: NotificationPreferences
): boolean {
  if (n.requiresAction && n.actionStatus === 'pending') return true;
  return resolveNotificationPriority(n, prefs) !== 'disabled';
}

export function notificationTimeMs(n: AppNotification): number {
  const src = n.createdAt;
  if (src === null) return Date.now();
  if (!src) return 0;
  if (typeof (src as { toMillis?: () => number }).toMillis === 'function') {
    return (src as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function formatRelativeTime(n: AppNotification): string {
  const ms = notificationTimeMs(n);
  if (!ms) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  const dt = new Date(ms);
  return dt.toLocaleDateString('en-NZ', { day: 'numeric', month: 'short' });
}

export function safeNotifId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-').slice(0, 128);
  return cleaned || `notif-${Date.now()}`;
}

function calendarDaysBetween(fromDateStr: string, toDateStr: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDateStr) || !/^\d{4}-\d{2}-\d{2}$/.test(toDateStr)) {
    return NaN;
  }
  const [fy, fm, fd] = fromDateStr.split('-').map(Number);
  const [ty, tm, td] = toDateStr.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86400000);
}

function addDaysUtc(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

interface CreateNotificationInput {
  id: string;
  userId: string;
  householdId: string;
  householdName: string;
  category: NotificationCategory;
  notificationType: NotificationType;
  title: string;
  message: string;
  referenceId?: string;
  referenceType: NotificationReferenceType;
  requiresAction?: boolean;
  actionStatus?: NotificationActionStatus;
  actionUrl: AppView;
  priority: NotificationPriority;
  actorUid?: string;
  actorName?: string;
  amountCents?: number;
  amountPlk?: number;
  prevRateText?: string;
  nextRateText?: string;
  pctChange?: number;
  dueDate?: string;
}

function buildNotificationDoc(input: CreateNotificationInput) {
  const id = safeNotifId(input.id);
  return {
    id,
    userId: input.userId,
    householdId: (input.householdId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128),
    householdName: sanitizeStr(input.householdName || '', SCHEMA_LIMITS.HOUSEHOLD_NAME_MAX),
    category: input.category,
    notificationType: input.notificationType,
    title: sanitizeStr(input.title, SCHEMA_LIMITS.NOTIF_TITLE_MAX) || 'Notification',
    message: sanitizeStr(input.message, SCHEMA_LIMITS.NOTIF_MESSAGE_MAX) || 'Update recorded.',
    referenceId: (input.referenceId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128),
    referenceType: input.referenceType,
    isRead: false,
    requiresAction: Boolean(input.requiresAction),
    actionStatus: input.actionStatus ?? (input.requiresAction ? 'pending' : 'none'),
    actionUrl: input.actionUrl,
    priority: input.priority,
    actorUid: (input.actorUid || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128),
    actorName: sanitizeStr(input.actorName || '', SCHEMA_LIMITS.DISPLAY_NAME_MAX),
    amountCents: Math.max(-1000000000, Math.min(1000000000, Math.round(input.amountCents ?? 0))),
    amountPlk: Math.max(-1000000000, Math.min(1000000000, Math.round(input.amountPlk ?? 0))),
    prevRateText: sanitizeStr(input.prevRateText || '', SCHEMA_LIMITS.NOTIF_RATE_TEXT_MAX),
    nextRateText: sanitizeStr(input.nextRateText || '', SCHEMA_LIMITS.NOTIF_RATE_TEXT_MAX),
    pctChange: Math.max(-100000, Math.min(100000, Number((input.pctChange ?? 0).toFixed(2)))),
    dueDate: input.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(input.dueDate) ? input.dueDate : '',
    createdAt: serverTimestamp(),
    readAt: null,
    updatedAt: serverTimestamp(),
  };
}

/** Write a notification safely (duplicate-resistant; never blocks primary workflow on error). */
async function deliverNotification(input: CreateNotificationInput): Promise<void> {
  const payload = buildNotificationDoc(input);
  try {
    await setDoc(doc(db, 'users', input.userId, 'notifications', payload.id), payload);
  } catch {
    // Non-fatal: e.g. duplicate idempotent doc already exists (update blocked on create) or offline
  }
}

// ---------------------------------------------------------------------------
// Preferences CRUD
// ---------------------------------------------------------------------------
export async function saveNotificationPreferences(
  uid: string,
  prefs: NotificationPreferences
): Promise<void> {
  const clean = mergeNotificationPreferences(prefs);
  try {
    await setDoc(doc(db, 'users', uid, 'settings', 'notifications'), {
      categoryPriorities: clean.categoryPriorities,
      channels: clean.channels,
      goalReminderDays: clean.goalReminderDays,
      paydayReminderDays: clean.paydayReminderDays,
      customPaydayDays: clean.customPaydayDays,
      exchangeRate: clean.exchangeRate,
      centre: clean.centre,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/settings/notifications`);
  }
}

export async function resetNotificationPreferences(uid: string): Promise<NotificationPreferences> {
  const defaults = mergeNotificationPreferences(null);
  await saveNotificationPreferences(uid, defaults);
  return defaults;
}

// ---------------------------------------------------------------------------
// Inbox Management Actions
// ---------------------------------------------------------------------------
export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
      isRead: true,
      readAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/notifications/${notificationId}`);
  }
}

export async function markNotificationUnread(uid: string, notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
      isRead: false,
      readAt: null,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/notifications/${notificationId}`);
  }
}

export async function markAllNotificationsRead(
  uid: string,
  unreadIds: string[]
): Promise<void> {
  if (unreadIds.length === 0) return;
  const chunks: string[][] = [];
  for (let i = 0; i < unreadIds.length; i += 20) {
    chunks.push(unreadIds.slice(i, i + 20));
  }
  try {
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.update(doc(db, 'users', uid, 'notifications', id), {
          isRead: true,
          readAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/notifications`);
  }
}

export async function deleteNotification(uid: string, notificationId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'notifications', notificationId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/notifications/${notificationId}`);
  }
}

export async function resolveOwnNotificationAction(
  uid: string,
  notificationId: string,
  status: NotificationActionStatus
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
      actionStatus: status,
      isRead: true,
      readAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if already updated or deleted
  }
}

// ---------------------------------------------------------------------------
// Browser Push Notifications (Real Web Notification API)
// ---------------------------------------------------------------------------
export function isBrowserPushSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getBrowserPushPermission(): NotificationPermission | 'unsupported' {
  if (!isBrowserPushSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestBrowserPushPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isBrowserPushSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function sendBrowserPush(n: AppNotification): void {
  if (!isBrowserPushSupported() || Notification.permission !== 'granted') return;
  try {
    new Notification(n.title, {
      body: n.message,
      tag: n.id,
      icon: '/pwa-192x192.png',
    });
  } catch {
    // Ignore browser restrictions (e.g. background tab quirks)
  }
}

// ---------------------------------------------------------------------------
// Event-Driven Notification Emitters (called after real Firestore mutations)
// ---------------------------------------------------------------------------
export async function emitClaimOrRequestNotifications(
  household: Pick<Household, 'id' | 'name'>,
  members: HouseholdMember[],
  submitter: HouseholdMember,
  tx: {
    id: string;
    type: 'earn' | 'cashout' | 'reward' | 'transfer';
    title: string;
    detail: string;
    amtPlk: number;
    date: string;
    targetUid?: string;
    targetName?: string;
  }
): Promise<void> {
  const admins = members.filter((m) => m.role === 'admin' && m.uid !== submitter.uid);
  const isClaim = tx.type === 'earn';

  await Promise.allSettled(
    admins.map((admin) =>
      deliverNotification({
        id: `${isClaim ? 'claim' : 'txreq'}-${tx.id}-${admin.uid}`,
        userId: admin.uid,
        householdId: household.id,
        householdName: household.name,
        category: isClaim ? 'claims' : 'approvals',
        notificationType: isClaim ? 'new_claim' : 'transaction_approval',
        title: isClaim
          ? `New claim: ${tx.title}`
          : `Approval required: ${tx.title}`,
        message: isClaim
          ? `${submitter.displayName} submitted a ${formatQrk(tx.amtPlk)} claim (${tx.detail}) on ${formatShortDate(tx.date)}.`
          : `${submitter.displayName} requested ${tx.title} (${formatQrk(tx.amtPlk)}) on ${formatShortDate(tx.date)}. ${tx.detail}`,
        referenceId: tx.id,
        referenceType: isClaim ? 'claim' : 'transaction',
        requiresAction: true,
        actionStatus: 'pending',
        actionUrl: 'dashboard',
        priority: isClaim ? 'high' : 'critical',
        actorUid: submitter.uid,
        actorName: submitter.displayName,
        amountPlk: tx.amtPlk,
        dueDate: tx.date,
      })
    )
  );
}

export async function emitTransactionDecisionNotifications(
  household: Pick<Household, 'id' | 'name'>,
  actor: HouseholdMember,
  tx: LedgerTransaction,
  status: 'approved' | 'rejected' | 'cancelled',
  decisionNote: string,
  members?: HouseholdMember[]
): Promise<void> {
  const isClaim = tx.type === 'earn';
  const actionLabel =
    status === 'approved' ? 'approved' : status === 'rejected' ? 'declined' : 'cancelled';

  // Update the acting admin's own pending notification immediately if they acted on someone else's request
  if (actor.uid !== tx.by) {
    const prefix = isClaim ? 'claim' : 'txreq';
    await resolveOwnNotificationAction(actor.uid, `${prefix}-${tx.id}-${actor.uid}`, status);
    // Also mark any other admin's pending notification status resolved
    if (members && members.length > 0) {
      await Promise.allSettled(
        members
          .filter((m) => m.role === 'admin' && m.uid !== actor.uid && m.uid !== tx.by)
          .map(async (otherAdmin) => {
            try {
              await updateDoc(
                doc(db, 'users', otherAdmin.uid, 'notifications', safeNotifId(`${prefix}-${tx.id}-${otherAdmin.uid}`)),
                {
                  actionStatus: status,
                  updatedAt: serverTimestamp(),
                }
              );
            } catch {
              // Non-fatal if doc doesn't exist or already updated
            }
          })
      );
    }
  }

  // Notify original requester when their submission is approved or rejected
  if (tx.by !== actor.uid && (status === 'approved' || status === 'rejected')) {
    const label = isClaim
      ? tx.taskName || 'Task claim'
      : tx.type === 'reward'
      ? tx.rewardTitle || 'Reward redemption'
      : tx.type === 'transfer'
      ? `Transfer to ${tx.targetName || 'member'}`
      : 'NZD cash-out';

    await deliverNotification({
      id: `txdec-${tx.id}-${status}-${tx.by}`,
      userId: tx.by,
      householdId: household.id,
      householdName: household.name,
      category: isClaim ? 'claims' : 'approvals',
      notificationType: isClaim ? 'claim_status_update' : 'transaction_status_update',
      title: `${label} ${actionLabel}`,
      message: `${actor.displayName} ${actionLabel} your ${label} (${formatQrk(tx.amt)})${
        decisionNote ? ` · “${decisionNote}”` : '.'
      }`,
      referenceId: tx.id,
      referenceType: isClaim ? 'claim' : 'transaction',
      requiresAction: false,
      actionStatus: status,
      actionUrl: 'ledger',
      priority: status === 'rejected' ? 'high' : 'normal',
      actorUid: actor.uid,
      actorName: actor.displayName,
      amountPlk: tx.amt,
      amountCents: tx.netCents || 0,
    });
  }

  // If a transfer was approved, notify recipient too
  if (tx.type === 'transfer' && status === 'approved' && tx.targetUid && tx.targetUid !== actor.uid) {
    const receivedPlk = Math.max(0, tx.amt - tx.feePlk);
    await deliverNotification({
      id: `xferin-${tx.id}-${tx.targetUid}`,
      userId: tx.targetUid,
      householdId: household.id,
      householdName: household.name,
      category: 'approvals',
      notificationType: 'transaction_status_update',
      title: `Received ${formatQrk(receivedPlk)} from ${tx.byName}`,
      message: `Transfer approved by ${actor.displayName}${tx.note ? ` · ${tx.note}` : '.'}`,
      referenceId: tx.id,
      referenceType: 'transaction',
      requiresAction: false,
      actionStatus: 'approved',
      actionUrl: 'ledger',
      priority: 'normal',
      actorUid: actor.uid,
      actorName: actor.displayName,
      amountPlk: receivedPlk,
    });
  }
}

export async function emitTreasuryIncomeNotifications(
  household: Pick<Household, 'id' | 'name'>,
  members: HouseholdMember[],
  actor: HouseholdMember,
  entry: {
    txId: string;
    kind: 'deposit' | 'adhoc';
    netCents: number;
    date: string;
    note: string;
  }
): Promise<void> {
  const recipients = members.filter((m) => m.uid !== actor.uid);
  const label = entry.kind === 'adhoc' ? 'ad-hoc income' : 'a pay day deposit';

  await Promise.allSettled(
    recipients.map((member) =>
      deliverNotification({
        id: `tinc-${entry.txId}-${member.uid}`,
        userId: member.uid,
        householdId: household.id,
        householdName: household.name,
        category: 'treasury',
        notificationType: 'treasury_income',
        title: `${entry.kind === 'adhoc' ? 'Ad-hoc income' : 'Pay day'} recorded in ${household.name}`,
        message: `${actor.displayName} recorded ${formatNzd(entry.netCents)} (${label}) on ${formatShortDate(entry.date)}${
          entry.note ? ` · ${entry.note}` : '.'
        }`,
        referenceId: entry.txId,
        referenceType: 'transaction',
        requiresAction: false,
        actionStatus: 'none',
        actionUrl: member.role === 'admin' ? 'treasury' : 'ledger',
        priority: 'normal',
        actorUid: actor.uid,
        actorName: actor.displayName,
        amountCents: entry.netCents,
        dueDate: entry.date,
      })
    )
  );
}

export async function emitGoalProposedNotifications(
  household: Pick<Household, 'id' | 'name'>,
  proposer: HouseholdMember,
  goalId: string,
  title: string,
  scope: 'personal' | 'shared',
  targetDate: string,
  requiredApprovers: string[],
  isRevision = false
): Promise<void> {
  const others = requiredApprovers.filter((uid) => uid !== proposer.uid);
  await Promise.allSettled(
    others.map((uid) =>
      deliverNotification({
        id: `goalprop-${goalId}-${isRevision ? 'rev' : 'new'}-${uid}`,
        userId: uid,
        householdId: household.id,
        householdName: household.name,
        category: 'goals',
        notificationType: 'goal_approval_needed',
        title: `${isRevision ? 'Revised goal' : 'Goal sign-off needed'}: ${title}`,
        message: `${proposer.displayName} ${isRevision ? 'revised and re-proposed' : 'proposed'} a ${scope} goal${
          targetDate ? ` due ${formatShortDate(targetDate)}` : ''
        }. Unanimous approval is required.`,
        referenceId: goalId,
        referenceType: 'goal',
        requiresAction: true,
        actionStatus: 'pending',
        actionUrl: 'goals',
        priority: 'high',
        actorUid: proposer.uid,
        actorName: proposer.displayName,
        dueDate: targetDate,
      })
    )
  );
}

export async function emitGoalVoteNotifications(
  household: Pick<Household, 'id' | 'name'>,
  voter: HouseholdMember,
  goal: HouseholdGoal,
  outcome: 'approved' | 'activated' | 'declined',
  note?: string
): Promise<void> {
  const status: NotificationActionStatus = outcome === 'declined' ? 'rejected' : 'approved';
  await resolveOwnNotificationAction(voter.uid, `goalprop-${goal.id}-new-${voter.uid}`, status);
  await resolveOwnNotificationAction(voter.uid, `goalprop-${goal.id}-rev-${voter.uid}`, status);

  if (goal.ownerUid !== voter.uid) {
    await deliverNotification({
      id: `goalvote-${goal.id}-${outcome}-${voter.uid}-${Date.now().toString(36)}`,
      userId: goal.ownerUid,
      householdId: household.id,
      householdName: household.name,
      category: 'goals',
      notificationType: 'goal_status_update',
      title:
        outcome === 'activated'
          ? `Goal approved & active: ${goal.title}`
          : outcome === 'declined'
          ? `Changes requested: ${goal.title}`
          : `Goal vote received: ${goal.title}`,
      message:
        outcome === 'activated'
          ? `${voter.displayName} gave final approval. Your ${goal.scope} goal is now active.`
          : outcome === 'declined'
          ? `${voter.displayName} requested changes${note ? `: “${note}”` : '.'}`
          : `${voter.displayName} approved your ${goal.scope} goal.`,
      referenceId: goal.id,
      referenceType: 'goal',
      requiresAction: false,
      actionStatus: status,
      actionUrl: 'goals',
      priority: outcome === 'declined' ? 'high' : 'normal',
      actorUid: voter.uid,
      actorName: voter.displayName,
    });
  }
}

// ---------------------------------------------------------------------------
// Time-Dependent & Live-State Evaluators (Idempotent, Zero Polling Reads)
// ---------------------------------------------------------------------------
function fxBaselineKey(uid: string, householdId: string, pair: ExchangeRatePair): string {
  return `molecular-fx-baseline-v1:${hashLocalKey(`${uid}:${householdId}:${pair}`)}`;
}

function readFxBaseline(uid: string, householdId: string, pair: ExchangeRatePair): number | null {
  try {
    const raw = window.localStorage.getItem(fxBaselineKey(uid, householdId, pair));
    if (!raw) return null;
    const num = Number(raw);
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

function writeFxBaseline(uid: string, householdId: string, pair: ExchangeRatePair, value: number): void {
  try {
    window.localStorage.setItem(fxBaselineKey(uid, householdId, pair), String(value));
  } catch {
    // ignore storage errors
  }
}

export async function evaluateUserReminders(args: {
  uid: string;
  household: Household;
  currentMember: HouseholdMember;
  goals: HouseholdGoal[];
  transactions: LedgerTransaction[];
  economy: DerivedEconomy;
  prefs: NotificationPreferences;
  existingIds: Set<string>;
  attemptedIds: Set<string>;
}): Promise<void> {
  const { uid, household, currentMember, goals, transactions, economy, prefs, existingIds, attemptedIds } = args;
  const today = todayDateStr();

  const trySend = async (input: CreateNotificationInput) => {
    const id = safeNotifId(input.id);
    if (existingIds.has(id) || attemptedIds.has(id)) return;
    attemptedIds.add(id);
    await deliverNotification({ ...input, id });
  };

  // 1. Personal & Shared Goal Due-Date Reminders
  const configuredGoalDays = prefs.goalReminderDays;
  for (const goal of goals) {
    if (goal.status !== 'active' || !goal.targetDate) continue;
    const isRelevant = goal.scope === 'shared' || goal.ownerUid === uid;
    if (!isRelevant) continue;
    const prefKey: NotificationPreferenceKey =
      goal.scope === 'shared' ? 'sharedGoalReminder' : 'personalGoalReminder';
    const configuredPriority = prefs.categoryPriorities[prefKey];
    if (configuredPriority === 'disabled') continue;

    const daysLeft = calendarDaysBetween(today, goal.targetDate);
    if (!Number.isFinite(daysLeft)) continue;
    if (!configuredGoalDays.includes(daysLeft)) continue;

    const id = `goal-${goal.id}-d${daysLeft}-${goal.targetDate}`;
    const whenText =
      daysLeft === 0 ? 'due today' : daysLeft === 1 ? 'due tomorrow' : `due in ${daysLeft} days`;

    await trySend({
      id,
      userId: uid,
      householdId: household.id,
      householdName: household.name,
      category: 'goals',
      notificationType:
        goal.scope === 'shared' ? 'shared_goal_reminder' : 'personal_goal_reminder',
      title: `${goal.scope === 'shared' ? 'Shared goal' : 'Personal goal'} ${whenText}: ${goal.title}`,
      message: `Target date is ${formatShortDate(goal.targetDate)} (${goal.currentValue.toLocaleString('en-NZ')} / ${goal.targetValue.toLocaleString('en-NZ')} ${goal.unit}).`,
      referenceId: goal.id,
      referenceType: 'goal',
      requiresAction: false,
      actionStatus: 'none',
      actionUrl: 'goals',
      priority: daysLeft <= 1 ? 'high' : configuredPriority,
      dueDate: goal.targetDate,
    });
  }

  // 2. Payday & Treasury Reminders (Weekly / Fortnightly / Monthly / Custom schedule)
  const paydayPriority = prefs.categoryPriorities.paydayReminder;
  if (paydayPriority !== 'disabled') {
    const cycle = deriveCurrentCycle(household, transactions);
    if (cycle.lastPaydayTx?.date) {
      const nextDate =
        prefs.customPaydayDays > 0
          ? addDaysUtc(cycle.lastPaydayTx.date, prefs.customPaydayDays)
          : household.paydayFrequency
          ? computeNextPaydayDate(cycle.lastPaydayTx.date, household.paydayFrequency)
          : '';

      if (nextDate) {
        const daysLeft = calendarDaysBetween(today, nextDate);
        const scheduleLabel =
          prefs.customPaydayDays > 0
            ? `every ${prefs.customPaydayDays} days`
            : formatPaydayFrequency(household.paydayFrequency).toLowerCase();

        if (Number.isFinite(daysLeft) && daysLeft <= 0) {
          await trySend({
            id: `payday-due-${household.id}-${nextDate}`,
            userId: uid,
            householdId: household.id,
            householdName: household.name,
            category: 'treasury',
            notificationType: 'payday_reminder',
            title:
              daysLeft === 0
                ? `Pay day is today (${household.name})`
                : `Pay day deposit due (${household.name})`,
            message:
              currentMember.role === 'admin'
                ? `Your ${scheduleLabel} pay day (${formatShortDate(nextDate)}) has arrived. Update the Treasury once income is received.`
                : `Scheduled ${scheduleLabel} pay day (${formatShortDate(nextDate)}) has arrived.`,
            referenceId: household.id,
            referenceType: 'household',
            requiresAction: false,
            actionStatus: 'none',
            actionUrl: currentMember.role === 'admin' ? 'treasury' : 'dashboard',
            priority: paydayPriority,
            dueDate: nextDate,
          });
        } else if (
          Number.isFinite(daysLeft) &&
          daysLeft > 0 &&
          daysLeft <= prefs.paydayReminderDays
        ) {
          await trySend({
            id: `payday-${household.id}-${nextDate}-d${prefs.paydayReminderDays}`,
            userId: uid,
            householdId: household.id,
            householdName: household.name,
            category: 'treasury',
            notificationType: 'payday_reminder',
            title: `Pay day in ${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`,
            message: `${household.name} (${scheduleLabel}) next pay day is ${formatShortDate(nextDate)}.`,
            referenceId: household.id,
            referenceType: 'household',
            requiresAction: false,
            actionStatus: 'none',
            actionUrl: currentMember.role === 'admin' ? 'treasury' : 'dashboard',
            priority: paydayPriority,
            dueDate: nextDate,
          });
        }
      }
    }
  }

  // 3. Exchange Rate Updates (threshold + direction + pair aware)
  const fxPriority = prefs.categoryPriorities.exchangeRateUpdate;
  if (fxPriority !== 'disabled' && economy.rateCentsPerPlk > 0) {
    const pairValues: Record<ExchangeRatePair, number> = {
      'QRK/NZD': economy.rateCentsPerPlk * PLK_PER_QRK,
      'NCL/NZD': economy.rateCentsPerPlk * PLK_PER_NCL,
    };

    for (const pair of prefs.exchangeRate.enabledPairs) {
      const currentCents = pairValues[pair];
      if (!Number.isFinite(currentCents) || currentCents <= 0) continue;

      const prevCents = readFxBaseline(uid, household.id, pair);
      if (prevCents === null) {
        writeFxBaseline(uid, household.id, pair, currentCents);
        continue;
      }

      const pctChange = ((currentCents - prevCents) / prevCents) * 100;
      const absPct = Math.abs(pctChange);
      if (absPct < prefs.exchangeRate.thresholdPct) continue;
      if (prefs.exchangeRate.direction === 'increase' && pctChange <= 0) continue;
      if (prefs.exchangeRate.direction === 'decrease' && pctChange >= 0) continue;

      const rateSlug = `${Math.round(prevCents)}-${Math.round(currentCents)}`;
      const pairSlug = pair.replace('/', '-');
      const id = `fx-${household.id}-${pairSlug}-${rateSlug}`;

      const prevText = formatNzd(Math.round(prevCents));
      const nextText = formatNzd(Math.round(currentCents));
      const sign = pctChange > 0 ? '+' : '';
      writeFxBaseline(uid, household.id, pair, currentCents);

      await trySend({
        id,
        userId: uid,
        householdId: household.id,
        householdName: household.name,
        category: 'exchange_rates',
        notificationType: 'exchange_rate_update',
        title: `${pair} moved ${sign}${pctChange.toFixed(1)}%`,
        message: `${household.name}: ${pair} changed from ${prevText} to ${nextText} (${sign}${pctChange.toFixed(2)}%).`,
        referenceId: household.id,
        referenceType: 'exchange_rate',
        requiresAction: false,
        actionStatus: 'none',
        actionUrl: 'dashboard',
        priority: fxPriority,
        prevRateText: prevText,
        nextRateText: nextText,
        pctChange,
      });
    }
  }
}

export async function emitPoolResetProposedNotifications(
  household: Pick<Household, 'id' | 'name'>,
  proposer: HouseholdMember,
  resetId: string,
  requiredAdminUids: string[],
  poolSnapshotCents: number,
  rationale: string
): Promise<void> {
  const recipients = requiredAdminUids.filter((uid) => uid !== proposer.uid);
  if (recipients.length === 0) return;

  await Promise.allSettled(
    recipients.map((adminUid) =>
      deliverNotification({
        id: `poolreset-prop-${resetId}-${adminUid}`,
        userId: adminUid,
        householdId: household.id,
        householdName: household.name,
        category: 'treasury',
        notificationType: 'transaction_approval',
        title: 'Pool reset vote requested',
        message: `${proposer.displayName} proposed resetting the ${formatNzd(
          poolSnapshotCents
        )} reward pool to $0.00. Rationale: “${rationale}”`,
        referenceId: resetId,
        referenceType: 'household',
        requiresAction: true,
        actionStatus: 'pending',
        actionUrl: 'treasury',
        priority: 'critical',
        actorUid: proposer.uid,
        actorName: proposer.displayName,
        amountCents: poolSnapshotCents,
      })
    )
  );
}

export async function emitPoolResetDecisionNotifications(
  household: Pick<Household, 'id' | 'name'>,
  actor: HouseholdMember,
  resetId: string,
  requiredAdminUids: string[],
  outcome: 'approved' | 'rejected' | 'cancelled',
  clearedCents: number,
  rationale: string,
  note = ''
): Promise<void> {
  // Mark pending vote notifications resolved for all admins
  await Promise.allSettled(
    requiredAdminUids.map(async (adminUid) => {
      if (adminUid === actor.uid) {
        await resolveOwnNotificationAction(
          adminUid,
          `poolreset-prop-${resetId}-${adminUid}`,
          outcome
        );
        return;
      }
      try {
        await updateDoc(
          doc(db, 'users', adminUid, 'notifications', safeNotifId(`poolreset-prop-${resetId}-${adminUid}`)),
          {
            actionStatus: outcome,
            updatedAt: serverTimestamp(),
          }
        );
      } catch {
        // Non-fatal if notification doc doesn't exist
      }
    })
  );

  const others = requiredAdminUids.filter((uid) => uid !== actor.uid);
  if (others.length === 0) return;

  const title =
    outcome === 'approved'
      ? 'Reward pool reset to $0.00'
      : outcome === 'rejected'
      ? 'Pool reset proposal declined'
      : 'Pool reset proposal cancelled';

  const message =
    outcome === 'approved'
      ? `All Admins approved resetting the pool (${formatNzd(
          clearedCents
        )} cleared to $0.00). Member balances and vault unchanged. Rationale: “${rationale}”`
      : outcome === 'rejected'
      ? `${actor.displayName} declined the pool reset proposal${
          note ? ` · “${note}”` : '.'
        } Pool balance remains unchanged.`
      : `${actor.displayName} cancelled the open pool reset proposal.`;

  await Promise.allSettled(
    others.map((adminUid) =>
      deliverNotification({
        id: `poolreset-${outcome}-${resetId}-${adminUid}`,
        userId: adminUid,
        householdId: household.id,
        householdName: household.name,
        category: 'treasury',
        notificationType: 'transaction_status_update',
        title,
        message,
        referenceId: resetId,
        referenceType: 'household',
        requiresAction: false,
        actionStatus: outcome,
        actionUrl: outcome === 'approved' ? 'ledger' : 'treasury',
        priority: outcome === 'approved' ? 'high' : 'normal',
        actorUid: actor.uid,
        actorName: actor.displayName,
        amountCents: outcome === 'approved' ? clearedCents : 0,
      })
    )
  );
}

