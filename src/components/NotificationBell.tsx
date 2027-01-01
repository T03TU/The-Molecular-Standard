import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Bell,
  Check,
  CheckCheck,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { friendlyFirestoreMessage } from '../lib/firebase';
import { approveGoal, decideTransaction } from '../lib/householdService';
import {
  NOTIFICATION_CATEGORY_LABELS,
  NOTIFICATION_PRIORITY_RANK,
  deleteNotification,
  formatRelativeTime,
  isNotificationVisibleForUser,
  markAllNotificationsRead,
  markNotificationRead,
  notificationTimeMs,
  resolveNotificationPriority,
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
  Household,
  HouseholdGoal,
  HouseholdMember,
  LedgerTransaction,
  NotificationPreferences,
  NotificationPriority,
} from '../types';

export interface NotificationBellProps {
  uid: string;
  household: Household;
  currentMember: HouseholdMember;
  members: HouseholdMember[];
  economy: DerivedEconomy;
  goals: HouseholdGoal[];
  transactions: LedgerTransaction[];
  notifications: AppNotification[];
  prefs: NotificationPreferences;
  onOpenCentre: (tab: 'history' | 'preferences') => void;
  onNavigate: (view: AppView) => void;
  notify: (msg: string, tone?: 'gold' | 'error' | 'sage') => void;
}

type BellTab = 'all' | 'action' | 'unread';

const PRIORITY_STYLE: Record<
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

export function NotificationBell({
  uid,
  household,
  currentMember,
  members,
  economy,
  goals,
  transactions,
  notifications,
  prefs,
  onOpenCentre,
  onNavigate,
  notify,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<BellTab>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const canApproveTx = hasPermission(currentMember, 'transactions:approve');

  const visibleItems = useMemo(() => {
    return notifications
      .filter((n) => isNotificationVisibleForUser(n, prefs))
      .map((n) => {
        const effective = resolveNotificationPriority(n, prefs);
        const priority: NotificationPriority = effective === 'disabled' ? n.priority : effective;
        return { n, priority };
      })
      .sort((a, b) => {
        const aAction = a.n.requiresAction && a.n.actionStatus === 'pending' ? 1 : 0;
        const bAction = b.n.requiresAction && b.n.actionStatus === 'pending' ? 1 : 0;
        if (aAction !== bAction) return bAction - aAction;
        if (prefs.centre.sortBy === 'priority' || prefs.centre.prioritiseImportant) {
          const rankDiff = NOTIFICATION_PRIORITY_RANK[b.priority] - NOTIFICATION_PRIORITY_RANK[a.priority];
          if (rankDiff !== 0) return rankDiff;
        }
        return notificationTimeMs(b.n) - notificationTimeMs(a.n);
      });
  }, [notifications, prefs]);

  const unreadIds = useMemo(
    () => visibleItems.filter(({ n }) => !n.isRead).map(({ n }) => n.id),
    [visibleItems]
  );

  const pendingActionCount = useMemo(
    () => visibleItems.filter(({ n }) => n.requiresAction && n.actionStatus === 'pending').length,
    [visibleItems]
  );

  const hasCriticalUnread = useMemo(
    () =>
      visibleItems.some(
        ({ n, priority }) => !n.isRead && (priority === 'critical' || (n.requiresAction && n.actionStatus === 'pending'))
      ),
    [visibleItems]
  );

  const filtered = useMemo(() => {
    if (tab === 'action') {
      return visibleItems.filter(({ n }) => n.requiresAction && n.actionStatus === 'pending');
    }
    if (tab === 'unread') {
      return visibleItems.filter(({ n }) => !n.isRead);
    }
    return visibleItems;
  }, [visibleItems, tab]);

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

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    function onPointerDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  async function handleOpenItem(n: AppNotification) {
    setOpen(false);
    if (!n.isRead) {
      void markNotificationRead(uid, n.id).catch(() => {});
    }
    onNavigate(n.actionUrl || 'dashboard');
  }

  async function handleMarkRead(n: AppNotification) {
    setBusyId(n.id);
    try {
      await markNotificationRead(uid, n.id);
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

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

  async function handleDelete(n: AppNotification) {
    setBusyId(n.id);
    try {
      await deleteNotification(uid, n.id);
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleTxAction(n: AppNotification, tx: LedgerTransaction, decision: 'approved' | 'rejected') {
    setBusyId(n.id);
    try {
      await decideTransaction(household, tx, currentMember, decision, economy, '', members);
      notify(
        decision === 'approved' ? 'Request approved.' : 'Request declined.',
        decision === 'approved' ? 'sage' : 'gold'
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

  const badgeCount = unreadIds.length;

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Notifications${badgeCount > 0 ? `, ${badgeCount} unread` : ''}`}
        aria-expanded={open}
        aria-haspopup="true"
        className={`relative p-2 rounded-lg border transition-colors cursor-pointer ${
          open
            ? 'border-gold/60 bg-panel-elevated text-gold-bright'
            : 'border-line bg-panel text-stone hover:text-gold-bright hover:border-line-strong'
        }`}
      >
        <Bell className="w-4 h-4" />
        {badgeCount > 0 && (
          <span
            className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full font-mono text-[10px] font-bold flex items-center justify-center leading-none tabular-nums shadow ${
              hasCriticalUnread
                ? 'bg-terracotta text-ivory'
                : 'bg-gold text-obsidian'
            }`}
          >
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notification centre"
          className="fixed top-[calc(3.75rem+env(safe-area-inset-top))] right-3 left-3 sm:left-auto sm:right-6 sm:w-[420px] max-h-[min(78dvh,600px)] z-50 border border-line-strong bg-panel rounded-xl shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Panel Header */}
          <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="font-serif text-lg text-gold-bright leading-none">Notifications</h2>
              {badgeCount > 0 && (
                <span className="text-[11px] font-mono tabular-nums text-stone-dim">
                  {badgeCount} unread
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {unreadIds.length > 0 && (
                <button
                  type="button"
                  disabled={busyId === '__all__'}
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-stone hover:text-gold-bright rounded-md hover:bg-panel-elevated transition-colors cursor-pointer disabled:opacity-50"
                  title="Mark all as read"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span className="hidden xs:inline">Read all</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenCentre('preferences');
                }}
                className="p-1.5 text-stone hover:text-gold-bright rounded-md hover:bg-panel-elevated transition-colors cursor-pointer"
                title="Notification preferences"
                aria-label="Notification preferences"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1.5 text-stone hover:text-ivory rounded-md hover:bg-panel-elevated transition-colors cursor-pointer"
                aria-label="Close notifications"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="px-3 py-2 border-b border-line bg-obsidian/40 flex items-center gap-1 shrink-0">
            {([
              ['all', `All (${visibleItems.length})`],
              ['action', `Action (${pendingActionCount})`],
              ['unread', `Unread (${unreadIds.length})`],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  tab === id
                    ? 'bg-gold/15 text-gold-bright font-medium'
                    : 'text-stone hover:text-ivory hover:bg-panel-elevated'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Notification List */}
          <div className="flex-1 overflow-y-auto overscroll-contain divide-y divide-line">
            {filtered.length === 0 ? (
              <div className="px-5 py-10 text-center space-y-2">
                <Bell className="w-6 h-6 text-stone-dim mx-auto opacity-70" />
                <p className="text-sm text-ivory">
                  {tab === 'action'
                    ? 'Nothing awaiting your action.'
                    : tab === 'unread'
                    ? 'You are all caught up.'
                    : 'No notifications yet.'}
                </p>
                <p className="text-xs text-stone-dim">
                  Updates for goals, pay days, claims, approvals, and exchange rates appear here in real time.
                </p>
              </div>
            ) : (
              filtered.slice(0, 20).map(({ n, priority }) => {
                const style = PRIORITY_STYLE[priority];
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
                  <div
                    key={n.id}
                    className={`border-l-2 ${style.border} px-4 py-3 transition-colors ${
                      n.isRead ? 'bg-panel/60' : 'bg-panel-elevated/45'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleOpenItem(n)}
                        className="flex-1 min-w-0 text-left cursor-pointer group"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] mb-0.5 flex-wrap">
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} />
                          <span className={`font-medium ${style.text}`}>{style.label}</span>
                          <span className="text-stone-dim">·</span>
                          <span className="text-stone-dim">
                            {NOTIFICATION_CATEGORY_LABELS[n.category]}
                          </span>
                          <span className="text-stone-dim">·</span>
                          <span className="text-stone-dim font-mono tabular-nums">
                            {formatRelativeTime(n)}
                          </span>
                        </div>
                        <p
                          className={`text-sm leading-snug break-words group-hover:text-gold-bright transition-colors ${
                            n.isRead ? 'text-stone font-normal' : 'text-ivory font-medium'
                          }`}
                        >
                          {n.title}
                        </p>
                        <p className="text-xs text-stone-dim mt-1 leading-relaxed break-words">
                          {n.message}
                        </p>
                        {n.requiresAction && n.actionStatus !== 'none' && (
                          <div className="mt-1.5 inline-flex items-center gap-1 text-[11px]">
                            {n.actionStatus === 'pending' ? (
                              <span className="inline-flex items-center gap-1 text-terracotta font-medium">
                                <AlertCircle className="w-3 h-3" />
                                Action required
                              </span>
                            ) : (
                              <span className="text-sage capitalize">
                                Status: {n.actionStatus}
                              </span>
                            )}
                          </div>
                        )}
                      </button>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        {!n.isRead && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleMarkRead(n)}
                            title="Mark as read"
                            aria-label="Mark as read"
                            className="p-1 text-stone-dim hover:text-gold-bright rounded hover:bg-obsidian/50 cursor-pointer disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDelete(n)}
                          title="Dismiss notification"
                          aria-label="Dismiss notification"
                          className="p-1 text-stone-dim hover:text-terracotta rounded hover:bg-obsidian/50 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Direct Inline Actions */}
                    {canActTx && matchedTx && (
                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleTxAction(n, matchedTx, 'approved')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-gold text-obsidian text-[11px] font-semibold rounded-md hover:bg-gold-bright cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-3 h-3" />
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleTxAction(n, matchedTx, 'rejected')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 border border-terracotta/45 text-terracotta text-[11px] font-medium rounded-md hover:bg-terracotta/10 cursor-pointer disabled:opacity-50"
                        >
                          <X className="w-3 h-3" />
                          Decline
                        </button>
                      </div>
                    )}
                    {selfBlockedTx && !canActTx && (
                      <p className="mt-2 text-[11px] text-gold">
                        Requires a different Admin to review
                      </p>
                    )}

                    {canActGoal && matchedGoal && (
                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleGoalApprove(n, matchedGoal)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-gold text-obsidian text-[11px] font-semibold rounded-md hover:bg-gold-bright cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-3 h-3" />
                          Approve goal
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenItem(n)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 border border-line-strong text-stone hover:text-ivory text-[11px] rounded-md cursor-pointer"
                        >
                          Review
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-2.5 border-t border-line bg-obsidian/50 flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenCentre('history');
              }}
              className="text-xs font-medium text-gold hover:text-gold-bright cursor-pointer"
            >
              View full history
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenCentre('preferences');
              }}
              className="text-xs text-stone hover:text-ivory cursor-pointer"
            >
              Preferences
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
