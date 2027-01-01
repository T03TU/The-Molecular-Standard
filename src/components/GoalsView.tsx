import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { formatShortDate } from '../lib/economy';
import { friendlyFirestoreMessage } from '../lib/firebase';
import {
  approveGoal,
  declineGoal,
  deleteGoal,
  logGoalProgress,
  proposeGoal,
  reviseAndReproposeGoal,
} from '../lib/householdService';
import { canDeleteGoal, canLogGoalProgress, canVoteOnGoal } from '../lib/rbac';
import type {
  GoalScope,
  GoalStatus,
  Household,
  HouseholdGoal,
  HouseholdMember,
} from '../types';
import { SCHEMA_LIMITS } from '../types';
import { MemberAvatar } from './MemberAvatar';

interface GoalsViewProps {
  household: Household;
  currentMember: HouseholdMember;
  members: HouseholdMember[];
  goals: HouseholdGoal[];
  notify: (msg: string, tone?: 'gold' | 'error' | 'sage') => void;
}

const UNIT_PRESETS = ['QRK', 'NZD', 'km', 'sessions', 'books', 'days'];

export function GoalsView({
  household,
  currentMember,
  members,
  goals,
  notify,
}: GoalsViewProps) {
  const [scopeFilter, setScopeFilter] = useState<'all' | GoalScope>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | GoalStatus>('all');
  const [showModal, setShowModal] = useState(false);
  const [revisingGoal, setRevisingGoal] = useState<HouseholdGoal | null>(null);

  // Proposal / revision form state
  const [scope, setScope] = useState<GoalScope>('personal');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [targetValue, setTargetValue] = useState('100');
  const [unit, setUnit] = useState('km');
  const [targetDate, setTargetDate] = useState('');
  const [rewardNote, setRewardNote] = useState('');
  const [saving, setSaving] = useState(false);

  // Inline voting & progress state
  const [busyId, setBusyId] = useState<string | null>(null);
  const [declineNotes, setDeclineNotes] = useState<Record<string, string>>({});
  const [progressDrafts, setProgressDrafts] = useState<Record<string, string>>({});

  const memberMap = useMemo(() => {
    const map: Record<string, HouseholdMember> = {};
    members.forEach((m) => {
      map[m.uid] = m;
    });
    return map;
  }, [members]);

  const needsMyApproval = useMemo(
    () => goals.filter((g) => canVoteOnGoal(currentMember, g)),
    [goals, currentMember]
  );

  const filtered = useMemo(() => {
    return goals.filter((g) => {
      if (scopeFilter !== 'all' && g.scope !== scopeFilter) return false;
      if (statusFilter !== 'all' && g.status !== statusFilter) return false;
      return true;
    });
  }, [goals, scopeFilter, statusFilter]);

  const counts = useMemo(() => {
    return {
      active: goals.filter((g) => g.status === 'active').length,
      proposed: goals.filter((g) => g.status === 'proposed').length,
      completed: goals.filter((g) => g.status === 'completed').length,
      personal: goals.filter((g) => g.scope === 'personal').length,
      shared: goals.filter((g) => g.scope === 'shared').length,
    };
  }, [goals]);

  function openNewModal(defaultScope: GoalScope = 'personal') {
    setRevisingGoal(null);
    setScope(defaultScope);
    setTitle('');
    setDescription('');
    setTargetValue('100');
    setUnit(defaultScope === 'shared' ? 'NZD' : 'km');
    setTargetDate('');
    setRewardNote('');
    setShowModal(true);
  }

  function openReviseModal(goal: HouseholdGoal) {
    setRevisingGoal(goal);
    setScope(goal.scope);
    setTitle(goal.title);
    setDescription(goal.description);
    setTargetValue(String(goal.targetValue));
    setUnit(goal.unit);
    setTargetDate(goal.targetDate);
    setRewardNote(goal.rewardNote);
    setShowModal(true);
  }

  async function handleSubmitModal(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (revisingGoal) {
        await reviseAndReproposeGoal(
          household.id,
          revisingGoal,
          currentMember,
          members,
          {
            title,
            description,
            targetValue: Number(targetValue),
            unit,
            targetDate,
            rewardNote,
          },
          household.name
        );
        notify(
          members.length <= 1
            ? 'Goal revised and activated.'
            : 'Goal revised and sent back to all members for approval.',
          'sage'
        );
      } else {
        await proposeGoal(
          household.id,
          currentMember,
          members,
          {
            title,
            description,
            scope,
            targetValue: Number(targetValue),
            unit,
            targetDate,
            rewardNote,
          },
          household.name
        );
        notify(
          members.length <= 1
            ? 'Goal created and active.'
            : `Goal proposed. Waiting on approval from ${members.length - 1} other household ${
                members.length - 1 === 1 ? 'member' : 'members'
              }.`,
          'sage'
        );
      }
      setShowModal(false);
      setRevisingGoal(null);
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleApprove(goal: HouseholdGoal) {
    setBusyId(goal.id);
    try {
      const next = await approveGoal(household.id, goal, currentMember, household.name);
      notify(
        next === 'active'
          ? `All parties approved "${goal.title}" — it is now active!`
          : `You approved "${goal.title}".`,
        'sage'
      );
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDecline(goal: HouseholdGoal) {
    setBusyId(goal.id);
    try {
      await declineGoal(
        household.id,
        goal,
        currentMember,
        declineNotes[goal.id] || '',
        household.name
      );
      setDeclineNotes((prev) => ({ ...prev, [goal.id]: '' }));
      notify(`Requested changes on "${goal.title}".`, 'gold');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleUpdateProgress(goal: HouseholdGoal, nextVal: number) {
    setBusyId(goal.id);
    try {
      const status = await logGoalProgress(household.id, goal, nextVal);
      setProgressDrafts((prev) => ({ ...prev, [goal.id]: '' }));
      notify(
        status === 'completed'
          ? `Goal "${goal.title}" reached 100%!`
          : `Progress updated for "${goal.title}".`,
        'sage'
      );
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(goal: HouseholdGoal) {
    setBusyId(goal.id);
    try {
      await deleteGoal(household.id, goal, currentMember);
      notify('Goal removed.', 'gold');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setBusyId(null);
    }
  }

  function renderGoalCard(goal: HouseholdGoal) {
    const pct =
      goal.targetValue > 0
        ? Math.min(100, Math.round((goal.currentValue / goal.targetValue) * 100))
        : 0;
    const owner = memberMap[goal.ownerUid];
    const canDelete = canDeleteGoal(currentMember, goal);
    const isAdminModerationDelete = goal.ownerUid !== currentMember.uid && canDelete;
    const canVote = canVoteOnGoal(currentMember, goal);
    const canLog = canLogGoalProgress(currentMember, goal);
    const waitingNames = goal.requiredApprovers
      .filter((uid) => !goal.approvals.includes(uid))
      .map((uid) => memberMap[uid]?.displayName || 'Member');
    const draftStr = progressDrafts[goal.id] ?? '';

    return (
      <article
        key={goal.id}
        className="border border-line bg-panel rounded-xl p-5 flex flex-col gap-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            {goal.scope === 'shared' ? (
              <div className="w-9 h-9 rounded-full border border-gold/40 bg-gold/10 flex items-center justify-center text-gold-bright shrink-0">
                <Users className="w-4 h-4" />
              </div>
            ) : owner ? (
              <MemberAvatar member={owner} size={36} />
            ) : (
              <div className="w-9 h-9 rounded-full border border-line bg-panel-elevated flex items-center justify-center text-stone shrink-0">
                <UserIcon className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-dim">
                <span className={goal.scope === 'shared' ? 'text-gold font-medium' : 'text-stone'}>
                  {goal.scope === 'shared' ? 'Shared goal' : 'Personal goal'}
                </span>
                <span>·</span>
                <span
                  className={
                    goal.status === 'active'
                      ? 'text-sage font-medium'
                      : goal.status === 'completed'
                      ? 'text-gold-bright font-medium'
                      : goal.status === 'declined'
                      ? 'text-terracotta font-medium'
                      : 'text-gold font-medium'
                  }
                >
                  {goal.status === 'proposed'
                    ? 'Awaiting unanimous approval'
                    : goal.status === 'active'
                    ? 'Active'
                    : goal.status === 'completed'
                    ? 'Completed'
                    : 'Changes requested'}
                </span>
              </div>
              <h3 className="font-serif text-2xl text-gold-bright leading-snug mt-0.5 break-words">
                {goal.title}
              </h3>
              <p className="text-xs text-stone-dim mt-0.5">
                Proposed by {owner?.displayName || goal.ownerName}
                {goal.targetDate ? ` · Due ${formatShortDate(goal.targetDate)}` : ''}
              </p>
            </div>
          </div>

          {canDelete && (
            <button
              type="button"
              disabled={busyId === goal.id}
              onClick={() => handleDelete(goal)}
              className="p-1.5 text-stone-dim hover:text-terracotta transition-colors cursor-pointer shrink-0"
              title={isAdminModerationDelete ? 'Admin moderation: delete goal' : 'Delete goal'}
              aria-label={`Delete ${goal.title}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {goal.description && (
          <p className="text-sm text-stone leading-relaxed">{goal.description}</p>
        )}

        {goal.rewardNote && (
          <p className="text-xs text-stone-dim">
            Outcome / reward: <span className="text-ivory">{goal.rewardNote}</span>
          </p>
        )}

        {/* Progress */}
        {(goal.status === 'active' || goal.status === 'completed') && (
          <div className="space-y-2 pt-1">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="text-stone">Progress</span>
              <span className="font-mono tabular-nums text-ivory">
                <strong className="text-gold-bright">
                  {goal.currentValue.toLocaleString('en-NZ')}
                </strong>{' '}
                / {goal.targetValue.toLocaleString('en-NZ')} {goal.unit} ({pct}%)
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-obsidian overflow-hidden border border-line/70">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${pct}%`,
                  backgroundColor:
                    goal.status === 'completed' ? 'var(--color-sage)' : 'var(--color-gold)',
                }}
              />
            </div>

            {canLog && (
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={busyId === goal.id}
                  onClick={() =>
                    handleUpdateProgress(goal, goal.currentValue + Math.max(1, Math.round(goal.targetValue * 0.05)))
                  }
                  className="px-2.5 py-1.5 text-xs font-mono bg-panel-elevated hover:bg-panel-hover text-gold-bright border border-line rounded-md cursor-pointer disabled:opacity-50"
                >
                  +{Math.max(1, Math.round(goal.targetValue * 0.05))} {goal.unit}
                </button>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={0}
                    max={1000000000}
                    value={draftStr}
                    onChange={(e) =>
                      setProgressDrafts((prev) => ({ ...prev, [goal.id]: e.target.value }))
                    }
                    placeholder="Set total"
                    className="w-28 bg-obsidian border border-line-strong rounded-md px-2.5 py-1.5 text-xs font-mono tabular-nums text-ivory"
                  />
                  <button
                    type="button"
                    disabled={busyId === goal.id || draftStr.trim() === ''}
                    onClick={() => handleUpdateProgress(goal, Number(draftStr))}
                    className="px-3 py-1.5 bg-gold text-obsidian text-xs font-semibold rounded-md hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-40"
                  >
                    Save
                  </button>
                </div>
                {goal.status === 'active' && (
                  <button
                    type="button"
                    disabled={busyId === goal.id}
                    onClick={() => handleUpdateProgress(goal, goal.targetValue)}
                    className="ml-auto text-xs text-sage hover:underline cursor-pointer disabled:opacity-50"
                  >
                    Mark complete
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Unanimous approval roster */}
        {goal.status === 'proposed' && (
          <div className="border-t border-line pt-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-stone">
                Approvals:{' '}
                <strong className="font-mono text-gold-bright tabular-nums">
                  {goal.approvals.length} / {goal.requiredApprovers.length}
                </strong>
              </span>
              {waitingNames.length > 0 && (
                <span className="text-stone-dim">Waiting on {waitingNames.join(', ')}</span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {goal.requiredApprovers.map((uid) => {
                const m = memberMap[uid];
                const approved = goal.approvals.includes(uid);
                return (
                  <div key={uid} className="flex items-center gap-1.5 text-xs">
                    {m && <MemberAvatar member={m} size={22} />}
                    <span className={approved ? 'text-ivory' : 'text-stone-dim'}>
                      {m?.displayName || 'Member'}
                    </span>
                    {approved ? (
                      <Check className="w-3.5 h-3.5 text-sage" />
                    ) : (
                      <span className="text-stone-dim">· pending</span>
                    )}
                  </div>
                );
              })}
            </div>

            {canVote && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                <input
                  type="text"
                  maxLength={SCHEMA_LIMITS.DECISION_NOTE_MAX}
                  value={declineNotes[goal.id] || ''}
                  onChange={(e) =>
                    setDeclineNotes((prev) => ({ ...prev, [goal.id]: e.target.value }))
                  }
                  placeholder="Optional note if requesting changes"
                  className="flex-1 bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-xs text-ivory placeholder:text-stone-dim"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyId === goal.id}
                    onClick={() => handleApprove(goal)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === goal.id}
                    onClick={() => handleDecline(goal)}
                    className="px-3.5 py-2 border border-terracotta/40 text-terracotta text-xs font-medium rounded-lg hover:bg-terracotta/10 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Request changes
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Declined state */}
        {goal.status === 'declined' && (
          <div className="border-t border-line pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-terracotta">
              {goal.rejectionNote || 'Changes were requested before approval.'}
            </p>
            {goal.ownerUid === currentMember.uid && (
              <button
                type="button"
                onClick={() => openReviseModal(goal)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-line-strong text-gold-bright text-xs font-medium rounded-lg hover:bg-panel-hover transition-colors cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Revise &amp; re-propose</span>
              </button>
            )}
          </div>
        )}
      </article>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] uppercase text-gold mb-1">
            Personal &amp; Shared Commitments
          </p>
          <h1 className="font-serif text-4xl text-gold-bright">Goals</h1>
          <p className="text-sm text-stone mt-1 max-w-2xl">
            Propose personal targets or shared household goals. Every proposed goal requires
            approval from all household members before it becomes active.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openNewModal('personal')}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-gold text-obsidian text-sm font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Propose goal</span>
        </button>
      </div>

      {/* Compact summary strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="border border-line bg-panel rounded-xl p-4">
          <p className="text-xs text-stone-dim">Active goals</p>
          <p className="font-mono text-2xl text-gold-bright tabular-nums mt-1">{counts.active}</p>
        </div>
        <div className="border border-line bg-panel rounded-xl p-4">
          <p className="text-xs text-stone-dim">Awaiting sign-off</p>
          <p className="font-mono text-2xl text-ivory tabular-nums mt-1">{counts.proposed}</p>
        </div>
        <div className="border border-line bg-panel rounded-xl p-4">
          <p className="text-xs text-stone-dim">Personal / Shared</p>
          <p className="font-mono text-2xl text-ivory tabular-nums mt-1">
            {counts.personal} <span className="text-stone-dim text-base">/</span> {counts.shared}
          </p>
        </div>
        <div className="border border-line bg-panel rounded-xl p-4">
          <p className="text-xs text-stone-dim">Completed</p>
          <p className="font-mono text-2xl text-sage tabular-nums mt-1">{counts.completed}</p>
        </div>
      </div>

      {/* Priority approval queue for current user */}
      {needsMyApproval.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-serif text-2xl text-gold-bright">
            Needs your approval ({needsMyApproval.length})
          </h2>
          <div className="space-y-4">{needsMyApproval.map(renderGoalCard)}</div>
        </section>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-panel border border-line rounded-lg max-w-full overflow-x-auto">
          {([
            ['all', 'All scopes'],
            ['personal', 'Personal'],
            ['shared', 'Shared'],
          ] as const).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setScopeFilter(val)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                scopeFilter === val ? 'bg-gold text-obsidian' : 'text-stone hover:text-ivory'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | GoalStatus)}
          className="bg-panel border border-line-strong rounded-lg px-3 py-2 text-xs text-ivory w-fit"
          aria-label="Filter goals by status"
        >
          <option value="all">All statuses</option>
          <option value="proposed">Awaiting approval</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="declined">Changes requested</option>
        </select>
      </div>

      {/* Goal list */}
      {filtered.length === 0 ? (
        <div className="border border-line bg-panel rounded-xl p-10 text-center space-y-3">
          <Target className="w-8 h-8 text-gold/70 mx-auto" />
          <p className="font-serif text-2xl text-gold-bright">No goals match this view</p>
          <p className="text-sm text-stone max-w-md mx-auto">
            Set a personal milestone or rally everyone behind a shared household target.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => openNewModal('personal')}
              className="px-4 py-2 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer"
            >
              Propose personal goal
            </button>
            <button
              type="button"
              onClick={() => openNewModal('shared')}
              className="px-4 py-2 border border-line-strong text-ivory text-xs font-medium rounded-lg hover:bg-panel-hover transition-colors cursor-pointer"
            >
              Propose shared goal
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map(renderGoalCard)}
        </div>
      )}

      {/* Propose / Revise Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
          <div className="w-full max-w-lg border border-line-strong bg-panel rounded-xl p-5 sm:p-6 space-y-5 max-h-[88dvh] overflow-y-auto overscroll-contain">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-gold uppercase tracking-wider font-medium">
                  {revisingGoal ? 'Revise Goal' : 'New Goal Proposal'}
                </p>
                <h2 className="font-serif text-3xl text-gold-bright mt-0.5">
                  {revisingGoal ? revisingGoal.title : 'Propose a goal'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowModal(false);
                  setRevisingGoal(null);
                }}
                className="p-1 text-stone hover:text-ivory cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitModal} className="space-y-4">
              {!revisingGoal && (
                <div className="grid grid-cols-2 gap-2 p-1 bg-obsidian border border-line rounded-lg">
                  <button
                    type="button"
                    onClick={() => setScope('personal')}
                    className={`inline-flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      scope === 'personal' ? 'bg-gold text-obsidian' : 'text-stone hover:text-ivory'
                    }`}
                  >
                    <UserIcon className="w-3.5 h-3.5" />
                    <span>Personal goal</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope('shared')}
                    className={`inline-flex items-center justify-center gap-2 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      scope === 'shared' ? 'bg-gold text-obsidian' : 'text-stone hover:text-ivory'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Shared goal</span>
                  </button>
                </div>
              )}

              <div>
                <label htmlFor="goalTitle" className="block text-xs text-stone mb-1">
                  Goal title
                </label>
                <input
                  id="goalTitle"
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.GOAL_TITLE_MAX}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    scope === 'shared'
                      ? 'e.g. Save for family weekend trip'
                      : 'e.g. Run 100 km this month'
                  }
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2 text-sm text-ivory"
                />
              </div>

              <div>
                <label htmlFor="goalDesc" className="block text-xs text-stone mb-1">
                  Description &amp; expectations
                </label>
                <textarea
                  id="goalDesc"
                  rows={2}
                  maxLength={SCHEMA_LIMITS.GOAL_DESC_MAX}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="How progress will be measured or shared."
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2 text-sm text-ivory resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="goalTarget" className="block text-xs text-stone mb-1">
                    Target number
                  </label>
                  <input
                    id="goalTarget"
                    type="number"
                    min={1}
                    max={1000000000}
                    required
                    value={targetValue}
                    onChange={(e) => setTargetValue(e.target.value)}
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-ivory"
                  />
                </div>
                <div>
                  <label htmlFor="goalUnit" className="block text-xs text-stone mb-1">
                    Unit
                  </label>
                  <input
                    id="goalUnit"
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.GOAL_UNIT_MAX}
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    placeholder="km, NZD, books…"
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm text-ivory"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {UNIT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setUnit(preset)}
                    className={`px-2 py-1 text-[11px] font-mono rounded border cursor-pointer transition-colors ${
                      unit === preset
                        ? 'border-gold text-gold-bright bg-gold/10'
                        : 'border-line text-stone-dim hover:text-ivory'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="goalDate" className="block text-xs text-stone mb-1">
                    Target date (optional)
                  </label>
                  <input
                    id="goalDate"
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm text-ivory"
                  />
                </div>
                <div>
                  <label htmlFor="goalReward" className="block text-xs text-stone mb-1">
                    Reward / incentive (optional)
                  </label>
                  <input
                    id="goalReward"
                    type="text"
                    maxLength={SCHEMA_LIMITS.GOAL_REWARD_NOTE_MAX}
                    value={rewardNote}
                    onChange={(e) => setRewardNote(e.target.value)}
                    placeholder="e.g. Celebration dinner"
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm text-ivory"
                  />
                </div>
              </div>

              <p className="text-xs text-stone-dim leading-relaxed border-t border-line pt-3">
                {members.length <= 1
                  ? 'You are currently the only household member, so this goal will activate immediately.'
                  : `Requires unanimous approval from all ${members.length} household members (${members
                      .map((m) => m.displayName)
                      .join(', ')}). Your own approval is recorded automatically.`}
              </p>

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    setRevisingGoal(null);
                  }}
                  className="px-4 py-2 text-xs text-stone hover:text-ivory cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50"
                >
                  {saving
                    ? 'Submitting…'
                    : revisingGoal
                    ? 'Re-propose goal'
                    : 'Submit proposal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
