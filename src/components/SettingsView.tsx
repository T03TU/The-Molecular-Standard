import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { Copy, RefreshCw, Shield, Trash2, UserMinus } from 'lucide-react';
import { PLK_PER_QRK, formatNzd, formatQrk } from '../lib/economy';
import { friendlyFirestoreMessage } from '../lib/firebase';
import {
  deleteReward,
  deleteTask,
  leaveHousehold,
  removeHouseholdMember,
  rotateInviteCode,
  saveReward,
  saveTask,
  updateHouseholdSettings,
  updateMemberDisplayName,
  updateMemberRole,
} from '../lib/householdService';
import type {
  Household,
  HouseholdMember,
  HouseholdReward,
  HouseholdTask,
  TaskLimit,
} from '../types';
import { SCHEMA_LIMITS } from '../types';

interface SettingsViewProps {
  user: User;
  household: Household;
  currentMember: HouseholdMember;
  members: HouseholdMember[];
  tasks: HouseholdTask[];
  rewards: HouseholdReward[];
  onLeftHousehold: () => void;
  notify: (msg: string, tone?: 'gold' | 'error' | 'sage') => void;
}

type SettingsTab = 'members' | 'rules' | 'tasks' | 'rewards';

export function SettingsView({
  user,
  household,
  currentMember,
  members,
  tasks,
  rewards,
  onLeftHousehold,
  notify,
}: SettingsViewProps) {
  const isAdmin = currentMember.role === 'admin';
  const [tab, setTab] = useState<SettingsTab>('members');

  // Profile name state
  const [myName, setMyName] = useState(currentMember.displayName);
  const [savingName, setSavingName] = useState(false);
  const [rotating, setRotating] = useState(false);

  // Rules state
  const [hhName, setHhName] = useState(household.name);
  const [targetQrk, setTargetQrk] = useState(String(household.target / PLK_PER_QRK));
  const [sweep, setSweep] = useState(String(household.sweep));
  const [feeCash, setFeeCash] = useState(String(household.feeCash));
  const [feeXfer, setFeeXfer] = useState(String(household.feeXfer));
  const [savingRules, setSavingRules] = useState(false);

  // Task form state
  const [editTaskId, setEditTaskId] = useState<string | undefined>();
  const [tName, setTName] = useState('');
  const [tQrk, setTQrk] = useState('50');
  const [tLimit, setTLimit] = useState<TaskLimit>('day');
  const [tCat, setTCat] = useState('Fitness');
  const [tProof, setTProof] = useState('');
  const [savingTask, setSavingTask] = useState(false);

  // Reward form state
  const [editRewardId, setEditRewardId] = useState<string | undefined>();
  const [rTitle, setRTitle] = useState('');
  const [rDesc, setRDesc] = useState('');
  const [rCost, setRCost] = useState('100');
  const [rCat, setRCat] = useState('Perk');
  const [rCash, setRCash] = useState('0');
  const [savingReward, setSavingReward] = useState(false);

  async function handleSaveMyName(e: FormEvent) {
    e.preventDefault();
    setSavingName(true);
    try {
      await updateMemberDisplayName(household.id, currentMember.uid, myName, true);
      notify('Display name updated.', 'sage');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setSavingName(false);
    }
  }

  async function handleCopyInvite() {
    try {
      await navigator.clipboard.writeText(household.inviteCode);
      notify('Invite code copied.', 'gold');
    } catch {
      notify(`Invite code: ${household.inviteCode}`, 'gold');
    }
  }

  async function handleRotateInvite() {
    setRotating(true);
    try {
      const code = await rotateInviteCode(household, currentMember.uid);
      notify(`New invite code created: ${code}`, 'sage');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setRotating(false);
    }
  }

  async function handleToggleRole(m: HouseholdMember) {
    const next = m.role === 'admin' ? 'member' : 'admin';
    try {
      await updateMemberRole(household.id, m.uid, next);
      notify(`${m.displayName} is now ${next}.`, 'sage');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  }

  async function handleRemoveMember(m: HouseholdMember) {
    try {
      await removeHouseholdMember(household.id, m.uid);
      notify(`${m.displayName} removed from household.`, 'gold');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  }

  async function handleLeave() {
    try {
      await leaveHousehold(user, household.id);
      notify('You left the household.', 'gold');
      onLeftHousehold();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  }

  async function handleSaveRules(e: FormEvent) {
    e.preventDefault();
    setSavingRules(true);
    try {
      await updateHouseholdSettings(household, currentMember, {
        name: hhName,
        targetQrk: Number(targetQrk),
        sweep: Number(sweep),
        feeCash: Number(feeCash),
        feeXfer: Number(feeXfer),
      });
      notify('Household rules saved.', 'sage');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setSavingRules(false);
    }
  }

  function resetTaskForm() {
    setEditTaskId(undefined);
    setTName('');
    setTQrk('50');
    setTLimit('day');
    setTCat('Fitness');
    setTProof('');
  }

  async function handleSaveTask(e: FormEvent) {
    e.preventDefault();
    setSavingTask(true);
    try {
      await saveTask(household.id, currentMember.uid, {
        id: editTaskId,
        name: tName,
        qrk: Number(tQrk),
        limit: tLimit,
        proof: tProof,
        category: tCat,
        active: true,
      });
      notify(editTaskId ? 'Task updated.' : 'Task added.', 'sage');
      resetTaskForm();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setSavingTask(false);
    }
  }

  function resetRewardForm() {
    setEditRewardId(undefined);
    setRTitle('');
    setRDesc('');
    setRCost('100');
    setRCat('Perk');
    setRCash('0');
  }

  async function handleSaveReward(e: FormEvent) {
    e.preventDefault();
    setSavingReward(true);
    try {
      await saveReward(household.id, currentMember.uid, {
        id: editRewardId,
        title: rTitle,
        description: rDesc,
        costQrk: Number(rCost),
        category: rCat,
        cashBackedNzd: Number(rCash) || 0,
        active: true,
      });
      notify(editRewardId ? 'Reward updated.' : 'Reward added to catalog.', 'sage');
      resetRewardForm();
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setSavingReward(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] uppercase text-gold mb-1">
            Household Setup
          </p>
          <h1 className="font-serif text-4xl text-gold-bright">Settings &amp; Roles</h1>
        </div>

        <div className="flex items-center gap-1 p-1 bg-panel border border-line rounded-lg w-fit flex-wrap">
          {([
            ['members', 'Members'],
            ...(isAdmin
              ? ([
                  ['rules', 'Rules'],
                  ['tasks', 'Tasks'],
                  ['rewards', 'Catalog'],
                ] as const)
              : []),
          ] as Array<[SettingsTab, string]>).map(([val, label]) => (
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

      {/* MEMBERS & PROFILE */}
      {tab === 'members' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleSaveMyName}
              className="border border-line bg-panel rounded-xl p-6 space-y-4"
            >
              <h2 className="font-serif text-2xl text-gold-bright">Your profile</h2>
              <div>
                <label htmlFor="myDisplay" className="block text-xs text-stone mb-1.5">
                  Display name
                </label>
                <input
                  id="myDisplay"
                  type="text"
                  required
                  maxLength={SCHEMA_LIMITS.DISPLAY_NAME_MAX}
                  value={myName}
                  onChange={(e) => setMyName(e.target.value)}
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2 text-sm text-ivory"
                />
              </div>
              <p className="text-xs text-stone-dim">
                Role: <span className="text-gold-bright capitalize">{currentMember.role}</span> · {user.email}
              </p>
              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="submit"
                  disabled={savingName}
                  className="px-4 py-2 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50"
                >
                  {savingName ? 'Saving…' : 'Save name'}
                </button>
                {currentMember.uid !== household.ownerId && (
                  <button
                    type="button"
                    onClick={handleLeave}
                    className="text-xs text-terracotta hover:underline cursor-pointer"
                  >
                    Leave household
                  </button>
                )}
              </div>
            </form>

            <div className="border border-line bg-panel rounded-xl p-6 space-y-4">
              <h2 className="font-serif text-2xl text-gold-bright">Invite code</h2>
              <p className="text-sm text-stone">
                Share this code so family or housemates can sign in with Google and join as Members.
              </p>
              <div className="flex items-center justify-between gap-3 bg-obsidian border border-line-strong rounded-lg px-4 py-3">
                <span className="font-mono text-xl tracking-[0.22em] text-gold-bright">
                  {household.inviteCode}
                </span>
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="inline-flex items-center gap-1.5 text-xs text-gold hover:text-gold-bright cursor-pointer whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </button>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleRotateInvite}
                  disabled={rotating}
                  className="inline-flex items-center gap-2 text-xs text-stone hover:text-gold-bright cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{rotating ? 'Rotating…' : 'Rotate invite code'}</span>
                </button>
              )}
            </div>
          </div>

          <section className="border border-line bg-panel rounded-xl overflow-x-auto">
            <table className="w-full min-w-[540px] text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-stone">
                  <th className="py-3 px-4 font-medium">Member</th>
                  <th className="py-3 px-4 font-medium">Role</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const isOwner = m.uid === household.ownerId;
                  return (
                    <tr
                      key={m.uid}
                      className="border-b border-line/60 last:border-b-0 hover:bg-panel-elevated/40"
                    >
                      <td className="py-3 px-4 text-ivory font-medium">
                        {m.displayName}
                        {m.uid === currentMember.uid && (
                          <span className="text-xs text-stone-dim ml-2">(you)</span>
                        )}
                        {isOwner && (
                          <span className="text-xs text-gold ml-2">· Owner</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs capitalize text-stone">
                        {m.role}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isAdmin && !isOwner ? (
                          <div className="inline-flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleToggleRole(m)}
                              className="inline-flex items-center gap-1 text-xs text-gold hover:text-gold-bright cursor-pointer whitespace-nowrap"
                            >
                              <Shield className="w-3.5 h-3.5" />
                              <span>{m.role === 'admin' ? 'Make Member' : 'Make Admin'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveMember(m)}
                              className="inline-flex items-center gap-1 text-xs text-terracotta hover:underline cursor-pointer whitespace-nowrap"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-stone-dim">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {/* RULES */}
      {tab === 'rules' && isAdmin && (
        <form
          onSubmit={handleSaveRules}
          className="max-w-2xl border border-line bg-panel rounded-xl p-6 space-y-5"
        >
          <h2 className="font-serif text-2xl text-gold-bright">Economy rules</h2>
          <div>
            <label htmlFor="rHhName" className="block text-xs text-stone mb-1.5">
              Household name
            </label>
            <input
              id="rHhName"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.HOUSEHOLD_NAME_MAX}
              value={hhName}
              onChange={(e) => setHhName(e.target.value)}
              className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="rTarget" className="block text-xs text-stone mb-1.5">
                Cycle target (QRK)
              </label>
              <input
                id="rTarget"
                type="number"
                min={100}
                max={10000000}
                required
                value={targetQrk}
                onChange={(e) => setTargetQrk(e.target.value)}
                className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm font-mono tabular-nums text-ivory"
              />
            </div>
            <div>
              <label htmlFor="rSweep" className="block text-xs text-stone mb-1.5">
                Sweep to vault (%)
              </label>
              <input
                id="rSweep"
                type="number"
                min={0}
                max={100}
                required
                value={sweep}
                onChange={(e) => setSweep(e.target.value)}
                className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm font-mono tabular-nums text-ivory"
              />
            </div>
            <div>
              <label htmlFor="rCash" className="block text-xs text-stone mb-1.5">
                Cash-out fee (%)
              </label>
              <input
                id="rCash"
                type="number"
                min={0}
                max={50}
                step={0.1}
                required
                value={feeCash}
                onChange={(e) => setFeeCash(e.target.value)}
                className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm font-mono tabular-nums text-ivory"
              />
            </div>
            <div>
              <label htmlFor="rXfer" className="block text-xs text-stone mb-1.5">
                Transfer burn fee (%)
              </label>
              <input
                id="rXfer"
                type="number"
                min={0}
                max={50}
                step={0.1}
                required
                value={feeXfer}
                onChange={(e) => setFeeXfer(e.target.value)}
                className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm font-mono tabular-nums text-ivory"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={savingRules}
            className="px-5 py-2.5 bg-gold text-obsidian text-sm font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50"
          >
            {savingRules ? 'Saving…' : 'Save rules'}
          </button>
        </form>
      )}

      {/* TASKS */}
      {tab === 'tasks' && isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveTask}
            className="lg:col-span-5 border border-line bg-panel rounded-xl p-6 space-y-4"
          >
            <h2 className="font-serif text-2xl text-gold-bright">
              {editTaskId ? 'Edit task' : 'Add task'}
            </h2>
            <div>
              <label htmlFor="tName" className="block text-xs text-stone mb-1">Task name</label>
              <input
                id="tName"
                type="text"
                required
                maxLength={SCHEMA_LIMITS.TASK_NAME_MAX}
                value={tName}
                onChange={(e) => setTName(e.target.value)}
                className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm text-ivory"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="tQrk" className="block text-xs text-stone mb-1">Reward (QRK)</label>
                <input
                  id="tQrk"
                  type="number"
                  min={1}
                  max={1000000}
                  step={1}
                  required
                  value={tQrk}
                  onChange={(e) => setTQrk(e.target.value)}
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-ivory"
                />
              </div>
              <div>
                <label htmlFor="tLimit" className="block text-xs text-stone mb-1">Frequency</label>
                <select
                  id="tLimit"
                  value={tLimit}
                  onChange={(e) => setTLimit(e.target.value as TaskLimit)}
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm text-ivory"
                >
                  <option value="day">Once a day</option>
                  <option value="any">Each time</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="tCat" className="block text-xs text-stone mb-1">Category</label>
              <input
                id="tCat"
                type="text"
                required
                maxLength={SCHEMA_LIMITS.CATEGORY_MAX}
                value={tCat}
                onChange={(e) => setTCat(e.target.value)}
                className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm text-ivory"
              />
            </div>
            <div>
              <label htmlFor="tProof" className="block text-xs text-stone mb-1">Expected proof</label>
              <input
                id="tProof"
                type="text"
                required
                maxLength={SCHEMA_LIMITS.TASK_PROOF_MAX}
                value={tProof}
                onChange={(e) => setTProof(e.target.value)}
                className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm text-ivory"
              />
            </div>
            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={savingTask}
                className="px-4 py-2 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50"
              >
                {savingTask ? 'Saving…' : editTaskId ? 'Update task' : 'Create task'}
              </button>
              {editTaskId && (
                <button
                  type="button"
                  onClick={resetTaskForm}
                  className="text-xs text-stone hover:text-ivory cursor-pointer"
                >
                  Cancel edit
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 border border-line bg-panel rounded-xl overflow-x-auto">
            <table className="w-full min-w-[460px] text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-stone">
                  <th className="py-3 px-4 font-medium">Task</th>
                  <th className="py-3 px-4 font-medium text-right">Reward</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {tasks.map((t) => (
                  <tr key={t.id} className="border-b border-line/60 last:border-b-0">
                    <td className="py-3 px-4">
                      <p className="text-ivory font-medium">{t.name}</p>
                      <p className="text-xs text-stone-dim">
                        {t.category} · {t.limit === 'day' ? 'Daily' : 'Each time'} · {t.proof}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-gold-bright tabular-nums whitespace-nowrap">
                      {formatQrk(t.amt)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setEditTaskId(t.id);
                            setTName(t.name);
                            setTQrk(String(t.amt / PLK_PER_QRK));
                            setTLimit(t.limit);
                            setTCat(t.category);
                            setTProof(t.proof);
                          }}
                          className="text-xs text-gold hover:text-gold-bright cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await deleteTask(household.id, t.id);
                              notify('Task removed.', 'gold');
                            } catch (err) {
                              notify(friendlyFirestoreMessage(err), 'error');
                            }
                          }}
                          className="text-terracotta hover:opacity-80 cursor-pointer"
                          aria-label={`Delete ${t.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* REWARDS */}
      {tab === 'rewards' && isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveReward}
            className="lg:col-span-5 border border-line bg-panel rounded-xl p-6 space-y-4"
          >
            <h2 className="font-serif text-2xl text-gold-bright">
              {editRewardId ? 'Edit reward' : 'Add catalog reward'}
            </h2>
            <div>
              <label htmlFor="rwTitle" className="block text-xs text-stone mb-1">Reward title</label>
              <input
                id="rwTitle"
                type="text"
                required
                maxLength={SCHEMA_LIMITS.REWARD_TITLE_MAX}
                value={rTitle}
                onChange={(e) => setRTitle(e.target.value)}
                className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm text-ivory"
              />
            </div>
            <div>
              <label htmlFor="rwDesc" className="block text-xs text-stone mb-1">Description</label>
              <textarea
                id="rwDesc"
                rows={2}
                maxLength={SCHEMA_LIMITS.REWARD_DESC_MAX}
                value={rDesc}
                onChange={(e) => setRDesc(e.target.value)}
                className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm text-ivory resize-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rwCost" className="block text-xs text-stone mb-1">Cost (QRK)</label>
                <input
                  id="rwCost"
                  type="number"
                  min={1}
                  max={1000000}
                  required
                  value={rCost}
                  onChange={(e) => setRCost(e.target.value)}
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-ivory"
                />
              </div>
              <div>
                <label htmlFor="rwCash" className="block text-xs text-stone mb-1">Pool NZD (optional)</label>
                <input
                  id="rwCash"
                  type="number"
                  min={0}
                  step={0.01}
                  value={rCash}
                  onChange={(e) => setRCash(e.target.value)}
                  className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-ivory"
                />
              </div>
            </div>
            <div>
              <label htmlFor="rwCat" className="block text-xs text-stone mb-1">Category</label>
              <input
                id="rwCat"
                type="text"
                required
                maxLength={SCHEMA_LIMITS.CATEGORY_MAX}
                value={rCat}
                onChange={(e) => setRCat(e.target.value)}
                className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm text-ivory"
              />
            </div>
            <div className="flex items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={savingReward}
                className="px-4 py-2 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50"
              >
                {savingReward ? 'Saving…' : editRewardId ? 'Update reward' : 'Add reward'}
              </button>
              {editRewardId && (
                <button
                  type="button"
                  onClick={resetRewardForm}
                  className="text-xs text-stone hover:text-ivory cursor-pointer"
                >
                  Cancel edit
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 border border-line bg-panel rounded-xl overflow-x-auto">
            <table className="w-full min-w-[460px] text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-stone">
                  <th className="py-3 px-4 font-medium">Reward</th>
                  <th className="py-3 px-4 font-medium text-right">Cost</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rewards.map((r) => (
                  <tr key={r.id} className="border-b border-line/60 last:border-b-0">
                    <td className="py-3 px-4">
                      <p className="text-ivory font-medium">{r.title}</p>
                      <p className="text-xs text-stone-dim">
                        {r.category}
                        {r.cashBackedCents > 0 ? ` · ${formatNzd(r.cashBackedCents)} pool` : ' · Perk'}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-gold-bright tabular-nums whitespace-nowrap">
                      {formatQrk(r.costPlk)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setEditRewardId(r.id);
                            setRTitle(r.title);
                            setRDesc(r.description);
                            setRCost(String(r.costPlk / PLK_PER_QRK));
                            setRCat(r.category);
                            setRCash(String(r.cashBackedCents / 100));
                          }}
                          className="text-xs text-gold hover:text-gold-bright cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await deleteReward(household.id, r.id);
                              notify('Reward removed.', 'gold');
                            } catch (err) {
                              notify(friendlyFirestoreMessage(err), 'error');
                            }
                          }}
                          className="text-terracotta hover:opacity-80 cursor-pointer"
                          aria-label={`Delete ${r.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
