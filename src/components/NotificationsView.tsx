import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Bell,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Mail,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { friendlyFirestoreMessage } from '../lib/firebase';
import { approveGoal, decideTransaction } from '../lib/householdService';
import {
  NOTIFICATION_CATEGORY_LABELS,
  NOTIFICATION_PREF_META,
  NOTIFICATION_PRIORITY_RANK,
  deleteNotification,
  formatRelativeTime,
  getBrowserPushPermission,
  isBrowserPushSupported,
  isNotificationVisibleForUser,
  markAllNotificationsRead,
  markNotificationRead,
  markNotificationUnread,
  mergeNotificationPreferences,
  notificationTimeMs,
  requestBrowserPushPermission,
  resetNotificationPreferences,
  resolveNotificationPriority,
  saveNotificationPreferences,
} from '../lib/notificationService';
import {
  canDecideTransaction,
  canVoteOnGoal,
  hasPermission,
  isSelfApprovalBlocked,
} from '../lib/rbac';
import type {
  AppNotification,
  AppView,
  DerivedEconomy,
  ExchangeRateDirection,
  ExchangeRatePair,
  Household,
  HouseholdGoal,
  HouseholdMember,
  LedgerTransaction,
  NotificationCategory,
  NotificationPreferenceKey,
  NotificationPreferences,
  NotificationPriority,
  NotificationPrioritySetting,
} from '../types';

export interface NotificationsViewProps {
  uid: string;
  household: Household;
  currentMember: HouseholdMember;
  members: HouseholdMember[];
  economy: DerivedEconomy;
  goals: HouseholdGoal[];
  transactions: LedgerTransaction[];
  notifications: AppNotification[];
  prefs: NotificationPreferences;
  initialTab?: 'history' | 'preferences';
  onPrefsSaved?: (next: NotificationPreferences) => void;
  onNavigate: (view: AppView) => void;
  notify: (msg: string, tone?: 'gold' | 'error' | 'sage') => void;
}

const PRIORITY_BADGE: Record<
  NotificationPriority,
  { dot: string; label: string; text: string; border: string }
> = {
  critical: {
    dot: 'bg-terracotta',
    label: 'Critical',
    text: 'text-terracotta',
    border: 'border-l-terracotta',
  },
  high: {
    dot: 'bg-gold',
    label: 'High',
    text: 'text-gold',
    border: 'border-l-gold',
  },
  normal: {
    dot: 'bg-sage',
    label: 'Normal',
    text: 'text-sage',
    border: 'border-l-sage/60',
  },
  low: {
    dot: 'bg-stone-dim',
    label: 'Low',
    text: 'text-stone-dim',
    border: 'border-l-line-strong',
  },
};

const PRIORITY_OPTIONS: ReadonlyArray<{
  value: NotificationPrioritySetting;
  label: string;
}> = [
  { value: 'critical', label: 'Critical' },
  { value: 'high', label: 'High' },
  { value: 'normal', label: 'Normal' },
  { value: 'low', label: 'Low' },
  { value: 'disabled', label: 'Disabled' },
];

export function NotificationsView({
  uid,
  household,
  currentMember,
  members,
  economy,
  goals,
  transactions,
  notifications,
  prefs,
  initialTab = 'history',
  onPrefsSaved,
  onNavigate,
  notify,
}: NotificationsViewProps) {
  const [tab, setTab] = useState<'history' | 'preferences'>(initialTab);
  const [categoryFilter, setCategoryFilter] = useState<'all' | NotificationCategory>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | NotificationPriority>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [sortMode, setSortMode] = useState<'priority' | 'chronological'>(prefs.centre.sortBy);
  const [lowExpanded, setLowExpanded] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Preferences draft state
  const [draft, setDraft] = useState<NotificationPreferences>(() => mergeNotificationPreferences(prefs));
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [pushPerm, setPushPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getBrowserPushPermission()
  );

  useEffect(() => {
    setDraft(mergeNotificationPreferences(prefs));
    setSortMode(prefs.centre.sortBy);
  }, [prefs]);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const canApproveTx = hasPermission(currentMember, 'transactions:approve');

  const txMap = useMemo(() => {
    const map = new Map<string, LedgerTransaction>();
    for (const tx of transactions) map.set(tx.id, tx);
    return map;
  }, [transactions]);

  const goalMap = useMemo(() => {
    const map = new Map<string, HouseholdGoal>();
    for (const g of goals) map.set(g.id, g);
    return map;
  }, [goals]);

  const resolvedAll = useMemo(() => {
    return notifications
      .filter((n) => isNotificationVisibleForUser(n, prefs))
      .map((n) => {
        const eff = resolveNotificationPriority(n, prefs);
        const priority: NotificationPriority = eff === 'disabled' ? n.priority : eff;
        return { n, priority };
      });
  }, [notifications, prefs]);

  const unreadIds = useMemo(
    () => resolvedAll.filter(({ n }) => !n.isRead).map(({ n }) => n.id),
    [resolvedAll]
  );

  const actionRequiredItems = useMemo(
    () =>
      resolvedAll
        .filter(({ n }) => n.requiresAction && n.actionStatus === 'pending')
        .sort((a, b) => {
          const rDiff = NOTIFICATION_PRIORITY_RANK[b.priority] - NOTIFICATION_PRIORITY_RANK[a.priority];
          return rDiff !== 0 ? rDiff : notificationTimeMs(b.n) - notificationTimeMs(a.n);
        }),
    [resolvedAll]
  );

  const filteredItems = useMemo(() => {
    return resolvedAll
      .filter(({ n, priority }) => {
        if (categoryFilter !== 'all' && n.category !== categoryFilter) return false;
        if (priorityFilter !== 'all' && priority !== priorityFilter) return false;
        if (statusFilter === 'unread' && n.isRead) return false;
        if (statusFilter === 'read' && !n.isRead) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortMode === 'priority' || prefs.centre.prioritiseImportant) {
          const rDiff = NOTIFICATION_PRIORITY_RANK[b.priority] - NOTIFICATION_PRIORITY_RANK[a.priority];
          if (rDiff !== 0 && sortMode === 'priority') return rDiff;
          if (prefs.centre.prioritiseImportant && sortMode === 'chronological') {
            const aImp = a.priority === 'critical' || a.priority === 'high' ? 1 : 0;
            const bImp = b.priority === 'critical' || b.priority === 'high' ? 1 : 0;
            if (aImp !== bImp) return bImp - aImp;
          }
        }
        return notificationTimeMs(b.n) - notificationTimeMs(a.n);
      });
  }, [resolvedAll, categoryFilter, priorityFilter, statusFilter, sortMode, prefs.centre.prioritiseImportant]);

  const splitSections = useMemo(() => {
    const actionIds = new Set(actionRequiredItems.map(({ n }) => n.id));
    const nonPinned =
      categoryFilter === 'all' && priorityFilter === 'all' && statusFilter === 'all'
        ? filteredItems.filter(({ n }) => !actionIds.has(n.id))
        : filteredItems;

    const highBand = prefs.centre.separateCriticalHigh
      ? nonPinned.filter(({ priority }) => priority === 'critical' || priority === 'high')
      : [];
    const highIds = new Set(highBand.map(({ n }) => n.id));

    const remaining = nonPinned.filter(({ n }) => !highIds.has(n.id));
    const lowGroup = prefs.centre.groupLowPriority
      ? remaining.filter(({ priority }) => priority === 'low')
      : [];
    const lowIds = new Set(lowGroup.map(({ n }) => n.id));
    const standard = remaining.filter(({ n }) => !lowIds.has(n.id));

    return { highBand, standard, lowGroup };
  }, [
    actionRequiredItems,
    filteredItems,
    categoryFilter,
    priorityFilter,
    statusFilter,
    prefs.centre.separateCriticalHigh,
    prefs.centre.groupLowPriority,
  ]);

  async function handleMarkAllRead() {
    if (unreadIds.length === 0) return;
    setBusyId('__all__');
    try {
      await markAllNotificationsRead(uid, unreadIds);
      notify('All notifications marked as read.', 'sage');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleRead(n: AppNotification) {
    setBusyId(n.id);
    try {
      if (n.isRead) {
        await markNotificationUnread(uid, n.id);
      } else {
        await markNotificationRead(uid, n.id);
      }
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(n: AppNotification) {
    setBusyId(n.id);
    try {
      await deleteNotification(uid, n.id);
      notify('Notification dismissed.', 'gold');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleNavigateItem(n: AppNotification) {
    if (!n.isRead) {
      void markNotificationRead(uid, n.id).catch(() => {});
    }
    onNavigate(n.actionUrl || 'dashboard');
  }

  async function handleTxAction(n: AppNotification, tx: LedgerTransaction, status: 'approved' | 'rejected') {
    setBusyId(n.id);
    try {
      await decideTransaction(household, tx, currentMember, status, economy, '', members);
      notify(
        status === 'approved' ? 'Request approved and recorded.' : 'Request declined.',
        status === 'approved' ? 'sage' : 'gold'
      );
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleGoalApprove(n: AppNotification, goal: HouseholdGoal) {
    setBusyId(n.id);
    try {
      const next = await approveGoal(household.id, goal, currentMember, household.name);
      notify(
        next === 'active' ? `Goal "${goal.title}" is now active!` : `You approved "${goal.title}".`,
        'sage'
      );
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  function setCategoryPriority(key: NotificationPreferenceKey, val: NotificationPrioritySetting) {
    setDraft((prev) => ({
      ...prev,
      categoryPriorities: {
        ...prev.categoryPriorities,
        [key]: val,
      },
    }));
  }

  function toggleGoalDay(day: number) {
    setDraft((prev) => {
      const exists = prev.goalReminderDays.includes(day);
      const next = exists
        ? prev.goalReminderDays.filter((d) => d !== day)
        : [...prev.goalReminderDays, day].sort((a, b) => b - a);
      return { ...prev, goalReminderDays: next };
    });
  }

  function toggleFxPair(pair: ExchangeRatePair) {
    setDraft((prev) => {
      const exists = prev.exchangeRate.enabledPairs.includes(pair);
      const next = exists
        ? prev.exchangeRate.enabledPairs.filter((p) => p !== pair)
        : [...prev.exchangeRate.enabledPairs, pair];
      return {
        ...prev,
        exchangeRate: {
          ...prev.exchangeRate,
          enabledPairs: next,
        },
      };
    });
  }

  async function handleTogglePush(checked: boolean) {
    if (!checked) {
      setDraft((prev) => ({ ...prev, channels: { ...prev.channels, push: false } }));
      return;
    }
    if (!isBrowserPushSupported()) {
      setPushPerm('unsupported');
      notify('Browser notifications are not supported in this browser.', 'error');
      return;
    }
    const perm = await requestBrowserPushPermission();
    setPushPerm(perm);
    if (perm === 'granted') {
      setDraft((prev) => ({ ...prev, channels: { ...prev.channels, push: true } }));
      notify('Browser push alerts enabled.', 'sage');
    } else {
      setDraft((prev) => ({ ...prev, channels: { ...prev.channels, push: false } }));
      notify('Browser notification permission was not granted.', 'error');
    }
  }

  async function handleSavePrefs() {
    setSavingPrefs(true);
    try {
      await saveNotificationPreferences(uid, draft);
      onPrefsSaved?.(draft);
      notify('Notification preferences saved.', 'sage');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleRestoreDefaults() {
    setSavingPrefs(true);
    try {
      const defaults = await resetNotificationPreferences(uid);
      setDraft(defaults);
      onPrefsSaved?.(defaults);
      notify('Notification preferences restored to defaults.', 'gold');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setSavingPrefs(false);
    }
  }

  function renderCard(n: AppNotification, priority: NotificationPriority) {
    const badge = PRIORITY_BADGE[priority];
    const isBusy = busyId === n.id;
    const sameHousehold = n.householdId === household.id;

    const matchedTx =
      sameHousehold &&
      (n.notificationType === 'transaction_approval' || n.notificationType === 'new_claim') &&
      n.actionStatus === 'pending' &&
      canApproveTx
        ? txMap.get(n.referenceId)
        : undefined;
    const canActTx = Boolean(matchedTx && canDecideTransaction(currentMember, matchedTx));
    const selfBlockedTx = Boolean(matchedTx && isSelfApprovalBlocked(currentMember, matchedTx));

    const matchedGoal =
      sameHousehold &&
      n.notificationType === 'goal_approval_needed' &&
      n.actionStatus === 'pending'
        ? goalMap.get(n.referenceId)
        : undefined;
    const canActGoal = Boolean(matchedGoal && canVoteOnGoal(currentMember, matchedGoal));

    return (
      <article
        key={n.id}
        className={`border border-line border-l-2 ${badge.border} rounded-xl p-4 sm:p-5 transition-colors ${
          n.isRead ? 'bg-panel/70' : 'bg-panel'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span className={`w-2 h-2 rounded-full shrink-0 ${badge.dot}`} />
              <span className={`font-medium ${badge.text}`}>{badge.label}</span>
              <span className="text-stone-dim">·</span>
              <span className="text-stone">{NOTIFICATION_CATEGORY_LABELS[n.category]}</span>
              {n.householdName && (
                <>
                  <span className="text-stone-dim">·</span>
                  <span className="text-stone-dim">{n.householdName}</span>
                </>
              )}
              <span className="text-stone-dim">·</span>
              <span className="font-mono text-stone-dim tabular-nums">
                {formatRelativeTime(n)}
              </span>
              {!n.isRead && (
                <span className="text-[11px] font-medium text-gold-bright">Unread</span>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleNavigateItem(n)}
              className="text-left group cursor-pointer block max-w-full"
            >
              <h3
                className={`text-base leading-snug break-words group-hover:text-gold-bright transition-colors ${
                  n.isRead ? 'text-stone font-medium' : 'text-ivory font-semibold'
                }`}
              >
                {n.title}
              </h3>
            </button>

            <p className="text-sm text-stone leading-relaxed break-words">{n.message}</p>

            {(n.prevRateText || n.nextRateText || n.requiresAction) && (
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                {n.prevRateText && n.nextRateText && (
                  <span className="font-mono tabular-nums text-stone-dim">
                    {n.prevRateText} → <strong className="text-ivory">{n.nextRateText}</strong>
                    {n.pctChange !== 0 && (
                      <span className={n.pctChange > 0 ? 'text-sage ml-1' : 'text-terracotta ml-1'}>
                        ({n.pctChange > 0 ? '+' : ''}
                        {n.pctChange.toFixed(2)}%)
                      </span>
                    )}
                  </span>
                )}
                {n.requiresAction && n.actionStatus !== 'none' && (
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      n.actionStatus === 'pending' ? 'text-terracotta' : 'text-sage capitalize'
                    }`}
                  >
                    {n.actionStatus === 'pending' ? (
                      <>
                        <AlertCircle className="w-3.5 h-3.5" />
                        Action required
                      </>
                    ) : (
                      `Status: ${n.actionStatus}`
                    )}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleToggleRead(n)}
              className="p-2 text-stone-dim hover:text-gold-bright rounded-lg hover:bg-panel-elevated transition-colors cursor-pointer disabled:opacity-50"
              title={n.isRead ? 'Mark as unread' : 'Mark as read'}
              aria-label={n.isRead ? 'Mark as unread' : 'Mark as read'}
            >
              <Check className={`w-4 h-4 ${n.isRead ? 'opacity-50' : ''}`} />
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => handleDelete(n)}
              className="p-2 text-stone-dim hover:text-terracotta rounded-lg hover:bg-panel-elevated transition-colors cursor-pointer disabled:opacity-50"
              title="Delete notification"
              aria-label="Delete notification"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="mt-3 pt-3 border-t border-line/70 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {canActTx && matchedTx && (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleTxAction(n, matchedTx, 'approved')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  Approve
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleTxAction(n, matchedTx, 'rejected')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-terracotta/45 text-terracotta text-xs font-medium rounded-lg hover:bg-terracotta/10 cursor-pointer disabled:opacity-50"
                >
                  <X className="w-3.5 h-3.5" />
                  Decline
                </button>
              </>
            )}
            {selfBlockedTx && !canActTx && (
              <span className="text-xs text-gold">
                Requires a different Admin to review
              </span>
            )}
            {canActGoal && matchedGoal && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => handleGoalApprove(n, matchedGoal)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                Approve goal
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleNavigateItem(n)}
            className="inline-flex items-center gap-1 text-xs text-gold hover:text-gold-bright cursor-pointer ml-auto"
          >
            <span>Open {n.actionUrl === 'dashboard' ? 'Overview' : n.actionUrl}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </article>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] uppercase text-gold mb-1">
            Real-Time Alerts
          </p>
          <h1 className="font-serif text-4xl text-gold-bright">Notifications</h1>
          <p className="text-sm text-stone mt-1">
            Review activity across goals, pay days, claims, approvals, and exchange rates — and control how each alert is prioritised.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-panel border border-line rounded-lg shrink-0 w-fit">
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'history' ? 'bg-gold text-obsidian font-semibold' : 'text-stone hover:text-ivory'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>History</span>
            {unreadIds.length > 0 && (
              <span className="font-mono tabular-nums opacity-85">({unreadIds.length})</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('preferences')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'preferences'
                ? 'bg-gold text-obsidian font-semibold'
                : 'text-stone hover:text-ivory'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Preferences</span>
          </button>
        </div>
      </div>

      {tab === 'history' ? (
        <div className="space-y-6">
          {/* Filters & Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 border border-line bg-panel rounded-xl p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'all' | NotificationCategory)}
                aria-label="Filter by category"
                className="bg-obsidian border border-line-strong rounded-lg px-3 py-1.5 text-xs text-ivory"
              >
                {(Object.keys(NOTIFICATION_CATEGORY_LABELS) as Array<'all' | NotificationCategory>).map(
                  (key) => (
                    <option key={key} value={key}>
                      {NOTIFICATION_CATEGORY_LABELS[key]}
                    </option>
                  )
                )}
              </select>

              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value as 'all' | NotificationPriority)}
                aria-label="Filter by priority"
                className="bg-obsidian border border-line-strong rounded-lg px-3 py-1.5 text-xs text-ivory"
              >
                <option value="all">All priorities</option>
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="normal">Normal</option>
                <option value="low">Low</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'unread' | 'read')}
                aria-label="Filter by read status"
                className="bg-obsidian border border-line-strong rounded-lg px-3 py-1.5 text-xs text-ivory"
              >
                <option value="all">All statuses</option>
                <option value="unread">Unread only</option>
                <option value="read">Read only</option>
              </select>

              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as 'priority' | 'chronological')}
                aria-label="Sort notifications"
                className="bg-obsidian border border-line-strong rounded-lg px-3 py-1.5 text-xs text-ivory"
              >
                <option value="priority">Sort: Priority</option>
                <option value="chronological">Sort: Most recent</option>
              </select>
            </div>

            {unreadIds.length > 0 && (
              <button
                type="button"
                disabled={busyId === '__all__'}
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-line-strong text-gold-bright text-xs font-medium rounded-lg hover:bg-panel-elevated cursor-pointer disabled:opacity-50"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read ({unreadIds.length})
              </button>
            )}
          </div>

          {/* Pinned Action Required */}
          {categoryFilter === 'all' &&
            priorityFilter === 'all' &&
            statusFilter === 'all' &&
            actionRequiredItems.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-terracotta" />
                  <h2 className="font-serif text-2xl text-gold-bright">
                    Action required ({actionRequiredItems.length})
                  </h2>
                </div>
                <div className="space-y-3">
                  {actionRequiredItems.map(({ n, priority }) => renderCard(n, priority))}
                </div>
              </section>
            )}

          {/* Separate Critical & High Priority Band */}
          {splitSections.highBand.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-serif text-2xl text-gold-bright">
                Critical &amp; high priority ({splitSections.highBand.length})
              </h2>
              <div className="space-y-3">
                {splitSections.highBand.map(({ n, priority }) => renderCard(n, priority))}
              </div>
            </section>
          )}

          {/* Standard Feed */}
          {splitSections.standard.length > 0 && (
            <section className="space-y-3">
              {(actionRequiredItems.length > 0 || splitSections.highBand.length > 0) && (
                <h2 className="font-serif text-2xl text-gold-bright">Updates</h2>
              )}
              <div className="space-y-3">
                {splitSections.standard.map(({ n, priority }) => renderCard(n, priority))}
              </div>
            </section>
          )}

          {/* Collapsible Low-Priority Group */}
          {splitSections.lowGroup.length > 0 && (
            <section className="space-y-3">
              <button
                type="button"
                onClick={() => setLowExpanded((prev) => !prev)}
                className="w-full flex items-center justify-between px-4 py-3 border border-line bg-panel rounded-xl text-sm text-stone hover:text-ivory cursor-pointer transition-colors"
              >
                <span>Low-priority updates ({splitSections.lowGroup.length})</span>
                {lowExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {lowExpanded && (
                <div className="space-y-3">
                  {splitSections.lowGroup.map(({ n, priority }) => renderCard(n, priority))}
                </div>
              )}
            </section>
          )}

          {filteredItems.length === 0 && (
            <div className="border border-line bg-panel rounded-xl px-6 py-12 text-center space-y-2">
              <Bell className="w-7 h-7 text-stone-dim mx-auto opacity-70" />
              <p className="font-serif text-2xl text-gold-bright">No notifications to show</p>
              <p className="text-sm text-stone max-w-md mx-auto">
                Real-time notifications for claims, approvals, goals, pay days, treasury deposits, and exchange rate changes will appear here automatically.
              </p>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Category Priorities */}
          <section className="border border-line bg-panel rounded-xl p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-serif text-2xl text-gold-bright">Priority per category</h2>
              <p className="text-sm text-stone mt-1">
                Set your own urgency level for every notification type. Pending approvals requiring your action always remain visible in-app even if optional alerts are disabled.
              </p>
            </div>

            <div className="divide-y divide-line">
              {NOTIFICATION_PREF_META.map((item) => {
                const value = draft.categoryPriorities[item.key];
                return (
                  <div
                    key={item.key}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ivory">{item.label}</p>
                      <p className="text-xs text-stone-dim mt-0.5">{item.description}</p>
                    </div>
                    <select
                      value={value}
                      aria-label={`Priority for ${item.label}`}
                      onChange={(e) =>
                        setCategoryPriority(item.key, e.target.value as NotificationPrioritySetting)
                      }
                      className="bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-xs text-ivory shrink-0 w-full sm:w-36"
                    >
                      {PRIORITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Delivery Channels */}
          <section className="border border-line bg-panel rounded-xl p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-serif text-2xl text-gold-bright">Delivery channels</h2>
              <p className="text-sm text-stone mt-1">
                Choose how alerts reach you across this device and account.
              </p>
            </div>

            <div className="space-y-3">
              <label className="flex items-start justify-between gap-4 p-3.5 border border-line rounded-lg cursor-pointer hover:border-line-strong">
                <div>
                  <p className="text-sm font-medium text-ivory">In-app notifications</p>
                  <p className="text-xs text-stone-dim mt-0.5">
                    Show real-time badge updates, dropdown alerts, and critical/high toast banners.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.channels.inApp}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      channels: { ...prev.channels, inApp: e.target.checked },
                    }))
                  }
                  className="mt-1 accent-[var(--color-gold)] w-4 h-4 shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-4 p-3.5 border border-line rounded-lg cursor-pointer hover:border-line-strong">
                <div>
                  <p className="text-sm font-medium text-ivory">Browser push notifications</p>
                  <p className="text-xs text-stone-dim mt-0.5">
                    Send native system alerts when new notifications arrive. Permission status:{' '}
                    <span className="font-mono text-gold-bright capitalize">{pushPerm}</span>.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.channels.push && pushPerm === 'granted'}
                  disabled={pushPerm === 'unsupported'}
                  onChange={(e) => handleTogglePush(e.target.checked)}
                  className="mt-1 accent-[var(--color-gold)] w-4 h-4 shrink-0 disabled:opacity-40"
                />
              </label>

              <label className="flex items-start justify-between gap-4 p-3.5 border border-line rounded-lg cursor-pointer hover:border-line-strong">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-stone-dim" />
                    <p className="text-sm font-medium text-ivory">Email notification preference</p>
                  </div>
                  <p className="text-xs text-stone-dim mt-0.5">
                    Saved to your profile for future digest delivery. External email dispatch is not connected in this client-only deployment.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.channels.email}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      channels: { ...prev.channels, email: e.target.checked },
                    }))
                  }
                  className="mt-1 accent-[var(--color-gold)] w-4 h-4 shrink-0"
                />
              </label>
            </div>
          </section>

          {/* Reminder Timing & Schedules */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="border border-line bg-panel rounded-xl p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="font-serif text-2xl text-gold-bright">Goal reminders</h2>
                <p className="text-xs text-stone mt-1">
                  Select how many days before a goal’s due date you want to be notified.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {([
                  [7, '7 days before'],
                  [3, '3 days before'],
                  [1, '1 day before'],
                  [0, 'On due date'],
                ] as const).map(([day, label]) => {
                  const active = draft.goalReminderDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleGoalDay(day)}
                      className={`px-3 py-2 text-xs rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'border-gold bg-gold/15 text-gold-bright font-medium'
                          : 'border-line bg-obsidian text-stone hover:text-ivory'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="border border-line bg-panel rounded-xl p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="font-serif text-2xl text-gold-bright">Payday reminders</h2>
                <p className="text-xs text-stone mt-1">
                  Uses the household payday frequency ({household.paydayFrequency || 'not set'}) unless you set a custom interval below.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="paydayAdvance" className="block text-xs text-stone mb-1">
                    Remind days before (0–14)
                  </label>
                  <input
                    id="paydayAdvance"
                    type="number"
                    min={0}
                    max={14}
                    value={draft.paydayReminderDays}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        paydayReminderDays: Math.max(0, Math.min(14, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-ivory"
                  />
                </div>
                <div>
                  <label htmlFor="customPaydayDays" className="block text-xs text-stone mb-1">
                    Custom cycle days (0 = household)
                  </label>
                  <input
                    id="customPaydayDays"
                    type="number"
                    min={0}
                    max={90}
                    value={draft.customPaydayDays}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        customPaydayDays: Math.max(0, Math.min(90, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-ivory"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* Exchange Rate Monitoring */}
          <section className="border border-line bg-panel rounded-xl p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-serif text-2xl text-gold-bright">Exchange rate monitoring</h2>
              <p className="text-xs text-stone mt-1">
                Avoid noisy alerts by choosing which currency pairs, minimum percentage move, and direction should notify you.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div>
                <span className="block text-xs text-stone mb-1.5">Monitored pairs</span>
                <div className="flex items-center gap-2">
                  {(['NCL/NZD', 'QRK/NZD'] as ExchangeRatePair[]).map((pair) => {
                    const active = draft.exchangeRate.enabledPairs.includes(pair);
                    return (
                      <button
                        key={pair}
                        type="button"
                        onClick={() => toggleFxPair(pair)}
                        className={`px-3 py-2 text-xs font-mono rounded-lg border cursor-pointer transition-colors ${
                          active
                            ? 'border-gold bg-gold/15 text-gold-bright font-semibold'
                            : 'border-line bg-obsidian text-stone hover:text-ivory'
                        }`}
                      >
                        {pair}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="fxThreshold" className="block text-xs text-stone mb-1.5">
                  Minimum change (%)
                </label>
                <input
                  id="fxThreshold"
                  type="number"
                  min={0.1}
                  max={50}
                  step={0.1}
                  value={draft.exchangeRate.thresholdPct}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      exchangeRate: {
                        ...prev.exchangeRate,
                        thresholdPct: Math.max(0.1, Math.min(50, Number(e.target.value) || 0.1)),
                      },
                    }))
                  }
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-ivory"
                />
              </div>

              <div>
                <label htmlFor="fxDirection" className="block text-xs text-stone mb-1.5">
                  Direction
                </label>
                <select
                  id="fxDirection"
                  value={draft.exchangeRate.direction}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      exchangeRate: {
                        ...prev.exchangeRate,
                        direction: e.target.value as ExchangeRateDirection,
                      },
                    }))
                  }
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm text-ivory"
                >
                  <option value="both">Increases &amp; decreases</option>
                  <option value="increase">Increases only</option>
                  <option value="decrease">Decreases only</option>
                </select>
              </div>
            </div>
          </section>

          {/* Notification Centre Display */}
          <section className="border border-line bg-panel rounded-xl p-5 sm:p-6 space-y-4">
            <h2 className="font-serif text-2xl text-gold-bright">Notification centre display</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="centreSort" className="block text-xs text-stone mb-1">
                  Default sort order
                </label>
                <select
                  id="centreSort"
                  value={draft.centre.sortBy}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      centre: {
                        ...prev.centre,
                        sortBy: e.target.value === 'chronological' ? 'chronological' : 'priority',
                      },
                    }))
                  }
                  className="w-full sm:w-64 bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm text-ivory"
                >
                  <option value="priority">By priority (Critical first)</option>
                  <option value="chronological">Chronological (Newest first)</option>
                </select>
              </div>

              <label className="flex items-start justify-between gap-3 p-3.5 border border-line rounded-lg cursor-pointer">
                <div>
                  <p className="text-sm text-ivory">Prioritise important items</p>
                  <p className="text-xs text-stone-dim">Float Critical &amp; High items above routine alerts.</p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.centre.prioritiseImportant}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      centre: { ...prev.centre, prioritiseImportant: e.target.checked },
                    }))
                  }
                  className="mt-1 accent-[var(--color-gold)] w-4 h-4 shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3.5 border border-line rounded-lg cursor-pointer">
                <div>
                  <p className="text-sm text-ivory">Separate Critical &amp; High band</p>
                  <p className="text-xs text-stone-dim">Display urgent updates in their own top section.</p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.centre.separateCriticalHigh}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      centre: { ...prev.centre, separateCriticalHigh: e.target.checked },
                    }))
                  }
                  className="mt-1 accent-[var(--color-gold)] w-4 h-4 shrink-0"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3.5 border border-line rounded-lg cursor-pointer sm:col-span-2">
                <div>
                  <p className="text-sm text-ivory">Group low-priority updates</p>
                  <p className="text-xs text-stone-dim">Collapse routine Low alerts into a single expandable group.</p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.centre.groupLowPriority}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      centre: { ...prev.centre, groupLowPriority: e.target.checked },
                    }))
                  }
                  className="mt-1 accent-[var(--color-gold)] w-4 h-4 shrink-0"
                />
              </label>
            </div>
          </section>

          {/* Save / Restore Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              disabled={savingPrefs}
              onClick={handleRestoreDefaults}
              className="inline-flex items-center gap-2 px-4 py-2.5 border border-line-strong text-stone hover:text-ivory text-sm rounded-lg hover:bg-panel-elevated cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-4 h-4" />
              Restore defaults
            </button>
            <button
              type="button"
              disabled={savingPrefs}
              onClick={handleSavePrefs}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-gold text-obsidian text-sm font-semibold rounded-lg hover:bg-gold-bright cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {savingPrefs ? 'Saving…' : 'Save preferences'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
