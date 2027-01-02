import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_FEE_CASH,
  DEFAULT_FEE_XFER,
  DEFAULT_REWARDS,
  DEFAULT_SWEEP_PCT,
  DEFAULT_TARGET_PLK,
  DEFAULT_TASKS,
  PLK_PER_QRK,
  calculateRateTaskReward,
  formatQty,
  generateInviteCode,
  isRateTask,
  makeId,
  quoteCashout,
  sanitizeStr,
  todayDateStr,
} from './economy';
import { OperationType, db, handleFirestoreError } from './firebase';
import {
  decryptWithPassphrase,
  encryptWithPassphrase,
  sanitizeSafeUrl,
  type EncryptedEnvelope,
} from './crypto';
import {
  assertPermission,
  canCancelPoolReset,
  canCancelTransaction,
  canDeleteGoal,
  isSelfApprovalBlocked,
} from './rbac';
import {
  emitClaimOrRequestNotifications,
  emitGoalProposedNotifications,
  emitGoalVoteNotifications,
  emitPoolResetDecisionNotifications,
  emitPoolResetProposedNotifications,
  emitTransactionDecisionNotifications,
  emitTreasuryIncomeNotifications,
} from './notificationService';

export interface NotificationContext {
  household: Pick<Household, 'id' | 'name'>;
  members: HouseholdMember[];
}

export const ADMIN_ONLY_INVITE_SENTINEL = 'ADMINONLY1';

export async function fetchAdminInviteCode(
  household: Household,
  admin: HouseholdMember
): Promise<string> {
  assertPermission(admin, 'household:manage_invites', 'Only household Admins can view the invite code.');
  try {
    const snap = await getDoc(doc(db, 'households', household.id, 'adminSecrets', 'invite'));
    if (snap.exists()) {
      const code = (snap.data() as { code?: string }).code;
      if (code) return code;
    }
  } catch {
    // Fall back to legacy field if adminSecrets doc does not exist yet
  }
  return household.inviteCode && household.inviteCode !== ADMIN_ONLY_INVITE_SENTINEL
    ? household.inviteCode
    : '';
}
import type {
  AvatarStyle,
  DerivedEconomy,
  GoalScope,
  Household,
  HouseholdGoal,
  HouseholdIconType,
  HouseholdMember,
  HouseholdReward,
  HouseholdSummary,
  HouseholdTask,
  InviteCodeDoc,
  LedgerTransaction,
  MemberRole,
  PaydayFrequency,
  PoolResetProposal,
  TaskLimit,
  TaskRateCurrency,
  TaskRewardMode,
  TxStatus,
  TxType,
  UserMembership,
  UserProfile,
} from '../types';
import { SCHEMA_LIMITS } from '../types';

function emptyTxBase(
  id: string,
  type: TxType,
  by: string,
  byName: string,
  status: TxStatus,
  date: string
) {
  return {
    id,
    type,
    by,
    byName: sanitizeStr(byName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Member',
    status,
    date,
    note: '',
    proofUrl: '',
    photoData: '',
    amt: 0,
    feePlk: 0,
    targetUid: '',
    targetName: '',
    taskId: '',
    taskName: '',
    rewardId: '',
    rewardTitle: '',
    incTotal: 0,
    capex: 0,
    opex: 0,
    leftCents: 0,
    netCents: 0,
    feeCents: 0,
    sweptCents: 0,
    vaultCents: 0,
    decidedBy: status === 'approved' ? by : '',
    decidedByName: status === 'approved' ? sanitizeStr(byName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) : '',
    decisionNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...(status === 'approved' ? { decidedAt: serverTimestamp() } : {}),
  };
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profile = {
      uid: user.uid,
      displayName: sanitizeStr(user.displayName || user.email?.split('@')[0] || 'Member', SCHEMA_LIMITS.DISPLAY_NAME_MAX),
      email: sanitizeStr(user.email || 'user@example.com', 120),
      photoURL: sanitizeStr(user.photoURL || '', 500),
      activeHouseholdId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return {
      ...profile,
      createdAt: undefined,
      updatedAt: undefined,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function setActiveHouseholdOnUser(
  user: User,
  memberName: string,
  householdId: string
): Promise<void> {
  const userRef = doc(db, 'users', user.uid);
  const existingUser = await getDoc(userRef);
  if (existingUser.exists()) {
    await updateDoc(userRef, {
      displayName: memberName,
      activeHouseholdId: householdId,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(userRef, {
      uid: user.uid,
      displayName: memberName,
      email: sanitizeStr(user.email || 'user@example.com', 120),
      photoURL: sanitizeStr(user.photoURL || '', 500),
      activeHouseholdId: householdId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
}

export async function saveUserMembership(
  uid: string,
  householdId: string,
  householdName: string,
  role: MemberRole
): Promise<void> {
  const cleanName = sanitizeStr(householdName, SCHEMA_LIMITS.HOUSEHOLD_NAME_MAX) || 'Household';
  const ref = doc(db, 'users', uid, 'memberships', householdId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const prev = existing.data() as UserMembership;
      if (prev.householdName === cleanName && prev.role === role) return;
      await updateDoc(ref, {
        householdName: cleanName,
        role,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        householdId,
        householdName: cleanName,
        role,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}/memberships/${householdId}`);
  }
}

export async function removeUserMembership(uid: string, householdId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'memberships', householdId));
  } catch {
    // Non-fatal cleanup if bookmark is already gone
  }
}

export async function loadUserHouseholds(
  user: User,
  fallbackActiveHouseholdId?: string
): Promise<HouseholdSummary[]> {
  const ids = new Set<string>();
  const bookmarkedIds = new Set<string>();

  try {
    const snap = await getDocs(
      query(collection(db, 'users', user.uid, 'memberships'), limit(20))
    );
    snap.docs.forEach((d) => {
      const data = d.data() as UserMembership;
      const id = data.householdId || d.id;
      if (id) {
        ids.add(id);
        bookmarkedIds.add(id);
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${user.uid}/memberships`);
  }

  if (fallbackActiveHouseholdId && fallbackActiveHouseholdId.trim()) {
    ids.add(fallbackActiveHouseholdId.trim());
  }

  if (ids.size === 0) return [];

  const results = await Promise.all(
    Array.from(ids).map(async (householdId): Promise<HouseholdSummary | null> => {
      try {
        const [hhSnap, memSnap] = await Promise.all([
          getDoc(doc(db, 'households', householdId)),
          getDoc(doc(db, 'households', householdId, 'members', user.uid)),
        ]);

        if (!hhSnap.exists() || !memSnap.exists()) {
          if (bookmarkedIds.has(householdId)) {
            await removeUserMembership(user.uid, householdId);
          }
          return null;
        }

        const household = hhSnap.data() as Household;
        const member = memSnap.data() as HouseholdMember;

        // Backfill legacy activeHouseholdId or keep bookmark name/role in sync
        void saveUserMembership(user.uid, household.id, household.name, member.role).catch(() => {
          // Ignore background bookmark sync errors
        });

        return { household, member };
      } catch {
        // User may have been removed or household deleted; drop stale bookmark
        if (bookmarkedIds.has(householdId)) {
          void removeUserMembership(user.uid, householdId);
        }
        return null;
      }
    })
  );

  return results
    .filter((entry): entry is HouseholdSummary => entry !== null)
    .sort((a, b) => a.household.name.localeCompare(b.household.name));
}

export async function createHousehold(
  user: User,
  name: string,
  targetQrk: number,
  displayName?: string
): Promise<string> {
  const cleanName = sanitizeStr(name, SCHEMA_LIMITS.HOUSEHOLD_NAME_MAX);
  if (!cleanName) throw new Error('Household name is required.');
  const targetPlk = Math.max(
    SCHEMA_LIMITS.TARGET_MIN_PLK,
    Math.min(SCHEMA_LIMITS.TARGET_MAX_PLK, Math.round(targetQrk * PLK_PER_QRK) || DEFAULT_TARGET_PLK)
  );
  const memberName = sanitizeStr(
    displayName || user.displayName || user.email?.split('@')[0] || 'Admin',
    SCHEMA_LIMITS.DISPLAY_NAME_MAX
  );

  const householdId = makeId('hh');
  const inviteCode = generateInviteCode(8);

  // Batch 1: Core household, owner admin member, invite lookup, and Admin-only secret (4 docs = 9 rule lookups, safely < 20 limit)
  const coreBatch = writeBatch(db);
  coreBatch.set(doc(db, 'households', householdId), {
    id: householdId,
    name: cleanName,
    inviteCode: ADMIN_ONLY_INVITE_SENTINEL,
    ownerId: user.uid,
    target: targetPlk,
    feeCash: DEFAULT_FEE_CASH,
    feeXfer: DEFAULT_FEE_XFER,
    sweep: DEFAULT_SWEEP_PCT,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  coreBatch.set(doc(db, 'households', householdId, 'members', user.uid), {
    uid: user.uid,
    displayName: memberName,
    photoURL: sanitizeStr(user.photoURL || '', 500),
    role: 'admin',
    colorIndex: 0,
    joinedViaCode: '',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  coreBatch.set(doc(db, 'inviteCodes', inviteCode), {
    code: inviteCode,
    householdId,
    householdName: cleanName,
    createdBy: user.uid,
    active: true,
    createdAt: serverTimestamp(),
  });
  coreBatch.set(doc(db, 'households', householdId, 'adminSecrets', 'invite'), {
    code: inviteCode,
    updatedAt: serverTimestamp(),
  });

  try {
    await coreBatch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `households/${householdId}`);
  }

  // Batch 2+: Seed default tasks and rewards in small batches (<=4 docs each = <=8 rule lookups per batch)
  const seedOps: Array<() => Promise<void>> = [];
  for (let i = 0; i < DEFAULT_TASKS.length; i += 4) {
    const chunk = DEFAULT_TASKS.slice(i, i + 4);
    seedOps.push(async () => {
      const b = writeBatch(db);
      chunk.forEach((t, offset) => {
        const taskId = `task-default-${i + offset + 1}`;
        b.set(doc(db, 'households', householdId, 'tasks', taskId), {
          id: taskId,
          name: t.name,
          amt: t.qrk * PLK_PER_QRK,
          limit: t.limit,
          proof: t.proof,
          category: t.category,
          active: true,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await b.commit();
    });
  }

  for (let i = 0; i < DEFAULT_REWARDS.length; i += 4) {
    const chunk = DEFAULT_REWARDS.slice(i, i + 4);
    seedOps.push(async () => {
      const b = writeBatch(db);
      chunk.forEach((r, offset) => {
        const rewardId = `reward-default-${i + offset + 1}`;
        b.set(doc(db, 'households', householdId, 'rewards', rewardId), {
          id: rewardId,
          title: r.title,
          description: r.description,
          costPlk: r.costQrk * PLK_PER_QRK,
          category: r.category,
          cashBackedCents: Math.round(r.cashBackedNzd * 100),
          active: true,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });
      await b.commit();
    });
  }

  try {
    await Promise.all(seedOps.map((run) => run()));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `households/${householdId}/tasks`);
  }

  // Update membership bookmark and activeHouseholdId LAST, after core household + admin membership are committed
  try {
    await saveUserMembership(user.uid, householdId, cleanName, 'admin');
    await setActiveHouseholdOnUser(user, memberName, householdId);
    return householdId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function joinHouseholdByCode(
  user: User,
  rawCode: string,
  displayName?: string
): Promise<string> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < SCHEMA_LIMITS.INVITE_CODE_MIN || code.length > SCHEMA_LIMITS.INVITE_CODE_MAX) {
    throw new Error('Please enter a valid 6–12 character invite code.');
  }
  const inviteRef = doc(db, 'inviteCodes', code);
  let inviteData: InviteCodeDoc;
  try {
    const snap = await getDoc(inviteRef);
    if (!snap.exists()) {
      throw new Error('No household found for that invite code.');
    }
    inviteData = snap.data() as InviteCodeDoc;
  } catch (err) {
    if (err instanceof Error && err.message.includes('No household found')) throw err;
    handleFirestoreError(err, OperationType.GET, `inviteCodes/${code}`);
  }

  if (!inviteData.active) {
    throw new Error('That invite code has been deactivated. Ask an Admin for the latest code.');
  }

  const householdId = inviteData.householdId;
  const memberName = sanitizeStr(
    displayName || user.displayName || user.email?.split('@')[0] || 'Member',
    SCHEMA_LIMITS.DISPLAY_NAME_MAX
  );

  // Check if user is already a member so we don't accidentally downgrade or overwrite
  const memberRef = doc(db, 'households', householdId, 'members', user.uid);
  let alreadyMember = false;
  try {
    const existingSnap = await getDoc(memberRef);
    alreadyMember = existingSnap.exists();
  } catch {
    // Non-members cannot read member docs before joining, so proceed to create membership
  }

  if (!alreadyMember) {
    const colorIndex = Math.floor(Math.random() * 7) + 1;
    try {
      await setDoc(memberRef, {
        uid: user.uid,
        displayName: memberName,
        photoURL: sanitizeStr(user.photoURL || '', 500),
        role: 'member',
        colorIndex,
        joinedViaCode: code,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `households/${householdId}/members/${user.uid}`);
    }
  }

  // Update membership bookmark and activeHouseholdId LAST, after membership is committed on the server
  try {
    let role: MemberRole = 'member';
    try {
      const memSnap = await getDoc(memberRef);
      if (memSnap.exists()) {
        role = (memSnap.data() as HouseholdMember).role || 'member';
      }
    } catch {
      // Keep default 'member' role
    }
    await saveUserMembership(user.uid, householdId, inviteData.householdName || 'Household', role);
    await setActiveHouseholdOnUser(user, memberName, householdId);
    return householdId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function leaveHousehold(user: User, householdId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'households', householdId, 'members', user.uid));
  batch.delete(doc(db, 'users', user.uid, 'memberships', householdId));
  batch.update(doc(db, 'users', user.uid), {
    activeHouseholdId: '',
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `households/${householdId}/members/${user.uid}`);
  }
}

export async function submitEarnClaim(
  householdId: string,
  member: HouseholdMember,
  task: HouseholdTask,
  date: string,
  note: string,
  proofUrl: string,
  photoData: string,
  notifyCtx?: NotificationContext,
  rateOptions?: {
    quantity: number;
    rateCentsPerPlk: number;
  }
): Promise<void> {
  assertPermission(member, 'transactions:submit');
  const safeUrl = sanitizeSafeUrl(sanitizeStr(proofUrl, SCHEMA_LIMITS.PROOF_URL_MAX));
  if (proofUrl.trim() && !safeUrl) {
    throw new Error('Proof link must start with https:// or http://.');
  }
  const id = makeId('tx');
  const cleanNote = sanitizeStr(note, SCHEMA_LIMITS.NOTE_MAX);

  let amt = task.amt;
  let rateFields: Record<string, string | number> = {};
  let notifDetail = cleanNote || 'Proof attached';

  if (isRateTask(task)) {
    const qty = rateOptions?.quantity ?? 0;
    const rateCentsPerPlk = rateOptions?.rateCentsPerPlk ?? 0;
    const calc = calculateRateTaskReward(task, qty, rateCentsPerPlk);
    if (!calc.valid) {
      throw new Error(calc.error);
    }
    amt = calc.plk;
    const rateCurrency = task.rateCurrency === 'nzd' ? 'nzd' : 'qrk';
    const rateUnit = sanitizeStr(task.rateUnit || 'unit', SCHEMA_LIMITS.TASK_RATE_UNIT_MAX);
    rateFields = {
      quantity: qty,
      rateUnit,
      rateCurrency,
      rateValue: Math.round(task.rateValue ?? 0),
      rateNzdCents: rateCurrency === 'nzd' ? calc.nzdCents : 0,
    };
    notifDetail = `${formatQty(qty)} ${rateUnit} · ${cleanNote || 'Proof attached'}`;
  }

  const payload = {
    ...emptyTxBase(id, 'earn', member.uid, member.displayName, 'pending', date),
    taskId: task.id,
    taskName: sanitizeStr(task.name, SCHEMA_LIMITS.TASK_NAME_MAX),
    amt,
    note: cleanNote,
    proofUrl: safeUrl,
    photoData: photoData.slice(0, SCHEMA_LIMITS.PHOTO_DATA_MAX),
    ...rateFields,
  };
  try {
    await setDoc(doc(db, 'households', householdId, 'transactions', id), payload);
  } catch (err) {
    console.error('Earn claim payload diagnostics:', {
      taskActive: task.active,
      taskRewardMode: task.rewardMode ?? 'missing',
      taskRateCurrency: task.rateCurrency ?? 'missing',
      taskRateValue: task.rateValue ?? 'missing',
      taskRateUnit: task.rateUnit ?? 'missing',
      taskMaxQty: task.maxQty ?? 'missing',
      amt: payload.amt,
      quantity: rateFields.quantity ?? 'none',
      rateCurrency: rateFields.rateCurrency ?? 'none',
      rateValue: rateFields.rateValue ?? 'none',
      rateUnit: rateFields.rateUnit ?? 'none',
      rateNzdCents: rateFields.rateNzdCents ?? 'none',
      dateValid: /^\d{4}-\d{2}-\d{2}$/.test(payload.date),
      noteLen: payload.note.length,
      proofUrlLen: payload.proofUrl.length,
      photoDataLen: payload.photoData.length,
      keyCount: Object.keys(payload).length,
    });
    handleFirestoreError(err, OperationType.CREATE, `households/${householdId}/transactions/${id}`);
  }
  if (notifyCtx) {
    void emitClaimOrRequestNotifications(notifyCtx.household, notifyCtx.members, member, {
      id,
      type: 'earn',
      title: sanitizeStr(task.name, SCHEMA_LIMITS.TASK_NAME_MAX),
      detail: sanitizeStr(notifDetail, 160),
      amtPlk: amt,
      date,
    });
  }
}

export async function submitCashoutRequest(
  householdId: string,
  member: HouseholdMember,
  amtPlk: number,
  note: string,
  notifyCtx?: NotificationContext
): Promise<void> {
  assertPermission(member, 'transactions:submit');
  const id = makeId('tx');
  const date = todayDateStr();
  const cleanAmt = Math.round(amtPlk);
  const cleanNote = sanitizeStr(note, SCHEMA_LIMITS.NOTE_MAX);
  const payload = {
    ...emptyTxBase(id, 'cashout', member.uid, member.displayName, 'pending', date),
    amt: cleanAmt,
    note: cleanNote,
  };
  try {
    await setDoc(doc(db, 'households', householdId, 'transactions', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `households/${householdId}/transactions/${id}`);
  }
  if (notifyCtx) {
    void emitClaimOrRequestNotifications(notifyCtx.household, notifyCtx.members, member, {
      id,
      type: 'cashout',
      title: 'NZD cash-out',
      detail: cleanNote || 'Pool redemption request',
      amtPlk: cleanAmt,
      date,
    });
  }
}

export async function submitRewardRedemption(
  householdId: string,
  member: HouseholdMember,
  reward: HouseholdReward,
  note: string,
  notifyCtx?: NotificationContext
): Promise<void> {
  assertPermission(member, 'transactions:submit');
  const id = makeId('tx');
  const date = todayDateStr();
  const cleanNote = sanitizeStr(note || reward.description, SCHEMA_LIMITS.NOTE_MAX);
  const payload = {
    ...emptyTxBase(id, 'reward', member.uid, member.displayName, 'pending', date),
    rewardId: reward.id,
    rewardTitle: sanitizeStr(reward.title, SCHEMA_LIMITS.REWARD_TITLE_MAX),
    amt: reward.costPlk,
    netCents: reward.cashBackedCents,
    note: cleanNote,
  };
  try {
    await setDoc(doc(db, 'households', householdId, 'transactions', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `households/${householdId}/transactions/${id}`);
  }
  if (notifyCtx) {
    void emitClaimOrRequestNotifications(notifyCtx.household, notifyCtx.members, member, {
      id,
      type: 'reward',
      title: sanitizeStr(reward.title, SCHEMA_LIMITS.REWARD_TITLE_MAX),
      detail: cleanNote || 'Reward redemption',
      amtPlk: reward.costPlk,
      date,
    });
  }
}

export async function submitTransfer(
  householdId: string,
  sender: HouseholdMember,
  recipient: HouseholdMember,
  amtPlk: number,
  feeXferPct: number,
  terms: string,
  notifyCtx?: NotificationContext
): Promise<void> {
  assertPermission(sender, 'transactions:submit');
  const id = makeId('tx');
  const date = todayDateStr();
  const cleanAmt = Math.round(amtPlk);
  const feePlk = Math.round((cleanAmt * feeXferPct) / 100);
  const cleanTerms = sanitizeStr(terms, SCHEMA_LIMITS.NOTE_MAX);
  const payload = {
    ...emptyTxBase(id, 'transfer', sender.uid, sender.displayName, 'pending', date),
    amt: cleanAmt,
    feePlk,
    targetUid: recipient.uid,
    targetName: sanitizeStr(recipient.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX),
    note: cleanTerms,
  };
  try {
    await setDoc(doc(db, 'households', householdId, 'transactions', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `households/${householdId}/transactions/${id}`);
  }
  if (notifyCtx) {
    void emitClaimOrRequestNotifications(notifyCtx.household, notifyCtx.members, sender, {
      id,
      type: 'transfer',
      title: `Transfer to ${recipient.displayName}`,
      detail: cleanTerms || 'Peer transfer request',
      amtPlk: cleanAmt,
      date,
      targetUid: recipient.uid,
      targetName: recipient.displayName,
    });
  }
}

export async function updatePaydayFrequency(
  household: Household,
  admin: HouseholdMember,
  frequency: PaydayFrequency
): Promise<void> {
  assertPermission(admin, 'treasury:manage', 'Only household Admins can set the payday frequency.');
  const allowed: PaydayFrequency[] = ['weekly', 'fortnightly', 'monthly'];
  if (!allowed.includes(frequency)) {
    throw new Error('Choose weekly, fortnightly, or monthly.');
  }
  if (household.paydayFrequency === frequency) return;

  const label = frequency.charAt(0).toUpperCase() + frequency.slice(1);
  const batch = writeBatch(db);
  batch.update(doc(db, 'households', household.id), {
    paydayFrequency: frequency,
    updatedAt: serverTimestamp(),
  });

  const txId = makeId('tx');
  batch.set(doc(db, 'households', household.id, 'transactions', txId), {
    ...emptyTxBase(txId, 'rule', admin.uid, admin.displayName, 'approved', todayDateStr()),
    note: sanitizeStr(
      household.paydayFrequency
        ? `Payday frequency changed from ${household.paydayFrequency} to ${frequency}`
        : `Payday frequency set to ${label}`,
      SCHEMA_LIMITS.NOTE_MAX
    ),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `households/${household.id}`);
  }
}

export async function submitPaydayDeposit(
  householdId: string,
  admin: HouseholdMember,
  incTotalCents: number,
  capexCents: number,
  opexCents: number,
  note: string,
  approveImmediately = true,
  dateStr?: string,
  notifyCtx?: NotificationContext
): Promise<void> {
  assertPermission(admin, 'treasury:manage', 'Only household Admins can record pay day deposits.');
  const cleanInc = Math.max(0, Math.round(incTotalCents));
  const cleanCapex = Math.max(0, Math.round(capexCents));
  const cleanOpex = Math.max(0, Math.round(opexCents));
  const leftCents = Math.max(0, cleanInc - cleanCapex - cleanOpex);
  const date = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : todayDateStr();
  const cleanNote = sanitizeStr(note, SCHEMA_LIMITS.NOTE_MAX);
  const id = makeId('tx');
  const payload = {
    ...emptyTxBase(
      id,
      'deposit',
      admin.uid,
      admin.displayName,
      approveImmediately ? 'approved' : 'pending',
      date
    ),
    incTotal: cleanInc,
    capex: cleanCapex,
    opex: cleanOpex,
    leftCents,
    note: cleanNote,
  };
  try {
    await setDoc(doc(db, 'households', householdId, 'transactions', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `households/${householdId}/transactions/${id}`);
  }
  if (notifyCtx && approveImmediately) {
    void emitTreasuryIncomeNotifications(notifyCtx.household, notifyCtx.members, admin, {
      txId: id,
      kind: 'deposit',
      netCents: leftCents,
      date,
      note: cleanNote,
    });
  }
}

export async function submitAdhocIncome(
  household: Household,
  admin: HouseholdMember,
  grossCents: number,
  deductionCents: number,
  dateStr: string,
  note: string,
  members?: HouseholdMember[]
): Promise<void> {
  assertPermission(admin, 'treasury:manage', 'Only household Admins can record ad-hoc income.');
  if (!household.paydayFrequency) {
    throw new Error('Set the household payday frequency first.');
  }
  const cleanGross = Math.round(grossCents);
  const cleanDeduction = Math.max(0, Math.round(deductionCents));
  const leftCents = cleanGross - cleanDeduction;
  if (cleanGross <= 0 || leftCents <= 0) {
    throw new Error('Net ad-hoc income added to the pool must be greater than $0.00.');
  }
  const cleanNote = sanitizeStr(note, SCHEMA_LIMITS.NOTE_MAX);
  if (!cleanNote) {
    throw new Error('Please describe the source of this ad-hoc income.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error('Please select a valid date.');
  }

  const id = makeId('tx');
  const payload = {
    ...emptyTxBase(id, 'adhoc', admin.uid, admin.displayName, 'approved', dateStr),
    incTotal: cleanGross,
    capex: 0,
    opex: cleanDeduction,
    leftCents,
    note: cleanNote,
  };
  try {
    await setDoc(doc(db, 'households', household.id, 'transactions', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `households/${household.id}/transactions/${id}`);
  }
  if (members && members.length > 0) {
    void emitTreasuryIncomeNotifications(household, members, admin, {
      txId: id,
      kind: 'adhoc',
      netCents: leftCents,
      date: dateStr,
      note: cleanNote,
    });
  }
}

export async function submitCycleClose(
  householdId: string,
  admin: HouseholdMember,
  sweptCents: number,
  note: string,
  approveImmediately = true
): Promise<void> {
  assertPermission(admin, 'treasury:manage', 'Only household Admins can close a pay cycle.');
  const id = makeId('tx');
  const payload = {
    ...emptyTxBase(
      id,
      'close',
      admin.uid,
      admin.displayName,
      approveImmediately ? 'approved' : 'pending',
      todayDateStr()
    ),
    sweptCents: approveImmediately ? Math.max(0, Math.round(sweptCents)) : 0,
    note: sanitizeStr(note || 'End of pay cycle sweep to savings vault', SCHEMA_LIMITS.NOTE_MAX),
  };
  try {
    await setDoc(doc(db, 'households', householdId, 'transactions', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `households/${householdId}/transactions/${id}`);
  }
}

export async function submitVaultWithdrawal(
  householdId: string,
  admin: HouseholdMember,
  vaultCents: number,
  purpose: string,
  approveImmediately = true
): Promise<void> {
  assertPermission(admin, 'treasury:manage', 'Only household Admins can withdraw from the vault.');
  const id = makeId('tx');
  const payload = {
    ...emptyTxBase(
      id,
      'vault',
      admin.uid,
      admin.displayName,
      approveImmediately ? 'approved' : 'pending',
      todayDateStr()
    ),
    vaultCents: Math.round(vaultCents),
    note: sanitizeStr(purpose, SCHEMA_LIMITS.NOTE_MAX),
  };
  try {
    await setDoc(doc(db, 'households', householdId, 'transactions', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `households/${householdId}/transactions/${id}`);
  }
}

export async function decideTransaction(
  household: Household,
  tx: LedgerTransaction,
  actor: HouseholdMember,
  status: 'approved' | 'rejected' | 'cancelled',
  economy: DerivedEconomy,
  decisionNote = '',
  members?: HouseholdMember[]
): Promise<void> {
  if (tx.status !== 'pending') {
    throw new Error('This transaction has already been finalized.');
  }

  const ref = doc(db, 'households', household.id, 'transactions', tx.id);
  const cleanDecisionNote = sanitizeStr(decisionNote, SCHEMA_LIMITS.DECISION_NOTE_MAX);

  if (status === 'cancelled') {
    if (!canCancelTransaction(actor, tx)) {
      throw new Error('You can only cancel your own pending requests.');
    }
    try {
      await updateDoc(ref, {
        status: 'cancelled',
        decidedBy: actor.uid,
        decidedByName: actor.displayName,
        updatedAt: serverTimestamp(),
        decidedAt: serverTimestamp(),
      });
      void emitTransactionDecisionNotifications(household, actor, tx, status, cleanDecisionNote, members);
      return;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `households/${household.id}/transactions/${tx.id}`);
    }
  }

  assertPermission(actor, 'transactions:approve', 'Only household Admins can approve or decline requests.');
  if (isSelfApprovalBlocked(actor, tx)) {
    throw new Error(
      'You cannot approve or decline your own task claim, reward, cash-out, or transfer. A different Admin must review it.'
    );
  }

  let netCents = tx.netCents;
  let feeCents = tx.feeCents;
  let sweptCents = tx.sweptCents;

  if (status === 'approved') {
    if (tx.type === 'cashout' || tx.type === 'reward' || tx.type === 'transfer') {
      const bal = economy.balances[tx.by] ?? 0;
      if (bal < tx.amt) {
        throw new Error(`${tx.byName} does not have enough tokens to cover this request.`);
      }
    }
    if (tx.type === 'cashout') {
      const q = quoteCashout(economy.rateCentsPerPlk, household.feeCash, tx.amt);
      if (q.netCents > economy.poolCents) {
        throw new Error('The reward pool does not hold enough NZD for this cash-out.');
      }
      netCents = q.netCents;
      feeCents = q.feeCents;
    }
    if (tx.type === 'reward' && tx.netCents > economy.poolCents) {
      throw new Error('The reward pool does not hold enough NZD for this cash-backed reward.');
    }
    if (tx.type === 'close') {
      sweptCents = economy.sweepableCents;
    }
    if (tx.type === 'vault' && tx.vaultCents > economy.vaultCents) {
      throw new Error('The savings vault does not hold enough NZD.');
    }
  }

  try {
    await updateDoc(ref, {
      status,
      decidedBy: actor.uid,
      decidedByName: actor.displayName,
      decisionNote: cleanDecisionNote,
      netCents,
      feeCents,
      sweptCents,
      updatedAt: serverTimestamp(),
      decidedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `households/${household.id}/transactions/${tx.id}`);
  }
  void emitTransactionDecisionNotifications(
    household,
    actor,
    { ...tx, netCents, feeCents, sweptCents },
    status,
    cleanDecisionNote,
    members
  );
}

export async function saveTask(
  householdId: string,
  admin: HouseholdMember,
  input: {
    id?: string;
    name: string;
    qrk: number;
    limit: TaskLimit;
    proof: string;
    category: string;
    active: boolean;
    rewardMode?: TaskRewardMode;
    rateCurrency?: TaskRateCurrency;
    rateAmount?: number; // human QRK or NZD per unit
    rateUnit?: string;
    maxQty?: number; // 0 or undefined = no cap
  }
): Promise<void> {
  assertPermission(admin, 'tasks:manage', 'Only household Admins can create or edit tasks.');
  const adminUid = admin.uid;
  const id = input.id || makeId('task');
  const rewardMode: TaskRewardMode = input.rewardMode === 'rate' ? 'rate' : 'fixed';

  let amt = Math.max(
    SCHEMA_LIMITS.TASK_AMT_MIN_PLK,
    Math.min(SCHEMA_LIMITS.TASK_AMT_MAX_PLK, Math.round(input.qrk * PLK_PER_QRK))
  );
  let rateCurrency: TaskRateCurrency = 'qrk';
  let rateValue = 0;
  let rateUnit = '';
  let maxQty = 0;

  if (rewardMode === 'rate') {
    rateCurrency = input.rateCurrency === 'nzd' ? 'nzd' : 'qrk';
    const rawRate = Number(input.rateAmount ?? 0);
    if (!Number.isFinite(rawRate) || rawRate <= 0) {
      throw new Error('Enter a per-unit rate greater than 0.');
    }
    rateValue = Math.round(rawRate * 100);
    if (rateValue < SCHEMA_LIMITS.TASK_RATE_VALUE_MIN || rateValue > SCHEMA_LIMITS.TASK_RATE_VALUE_MAX) {
      throw new Error(
        rateCurrency === 'nzd'
          ? 'Rate must be between $0.01 and $1,000,000.00 per unit.'
          : 'Rate must be between 0.01 and 1,000,000 QRK per unit.'
      );
    }
    rateUnit = sanitizeStr(input.rateUnit || '', SCHEMA_LIMITS.TASK_RATE_UNIT_MAX);
    if (!rateUnit) {
      throw new Error('Specify a unit label (for example: km, gym session, or hour).');
    }
    const rawMax = Number(input.maxQty ?? 0);
    if (!Number.isFinite(rawMax) || rawMax < 0 || rawMax > SCHEMA_LIMITS.TASK_QTY_MAX) {
      throw new Error(`Max quantity cap must be between 0 and ${SCHEMA_LIMITS.TASK_QTY_MAX}.`);
    }
    maxQty = rawMax > 0 ? rawMax : 0;
    // Keep required legacy amt field populated within [100, 100000000] PLK
    amt = Math.max(
      SCHEMA_LIMITS.TASK_AMT_MIN_PLK,
      Math.min(SCHEMA_LIMITS.TASK_AMT_MAX_PLK, rateValue)
    );
  }

  const taskFields = {
    name: sanitizeStr(input.name, SCHEMA_LIMITS.TASK_NAME_MAX),
    amt,
    limit: input.limit,
    proof: sanitizeStr(input.proof, SCHEMA_LIMITS.TASK_PROOF_MAX),
    category: sanitizeStr(input.category || 'General', SCHEMA_LIMITS.CATEGORY_MAX),
    active: input.active,
    rewardMode,
    rateCurrency,
    rateValue,
    rateUnit,
    maxQty,
  };

  const ref = doc(db, 'households', householdId, 'tasks', id);
  try {
    if (input.id) {
      await updateDoc(ref, {
        ...taskFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        ...taskFields,
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `households/${householdId}/tasks/${id}`);
  }
}

export async function deleteTask(
  householdId: string,
  taskId: string,
  admin: HouseholdMember
): Promise<void> {
  assertPermission(admin, 'tasks:manage', 'Only household Admins can delete tasks.');
  try {
    await deleteDoc(doc(db, 'households', householdId, 'tasks', taskId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `households/${householdId}/tasks/${taskId}`);
  }
}

export async function saveReward(
  householdId: string,
  admin: HouseholdMember,
  input: {
    id?: string;
    title: string;
    description: string;
    costQrk: number;
    category: string;
    cashBackedNzd: number;
    active: boolean;
  }
): Promise<void> {
  assertPermission(admin, 'rewards:manage', 'Only household Admins can create or edit rewards.');
  const adminUid = admin.uid;
  const id = input.id || makeId('rwd');
  const costPlk = Math.max(
    SCHEMA_LIMITS.REWARD_COST_MIN_PLK,
    Math.min(SCHEMA_LIMITS.REWARD_COST_MAX_PLK, Math.round(input.costQrk * PLK_PER_QRK))
  );
  const cashBackedCents = Math.max(0, Math.round((input.cashBackedNzd || 0) * 100));
  const ref = doc(db, 'households', householdId, 'rewards', id);
  try {
    if (input.id) {
      await updateDoc(ref, {
        title: sanitizeStr(input.title, SCHEMA_LIMITS.REWARD_TITLE_MAX),
        description: sanitizeStr(input.description, SCHEMA_LIMITS.REWARD_DESC_MAX),
        costPlk,
        category: sanitizeStr(input.category || 'Perk', SCHEMA_LIMITS.CATEGORY_MAX),
        cashBackedCents,
        active: input.active,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        title: sanitizeStr(input.title, SCHEMA_LIMITS.REWARD_TITLE_MAX),
        description: sanitizeStr(input.description, SCHEMA_LIMITS.REWARD_DESC_MAX),
        costPlk,
        category: sanitizeStr(input.category || 'Perk', SCHEMA_LIMITS.CATEGORY_MAX),
        cashBackedCents,
        active: input.active,
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `households/${householdId}/rewards/${id}`);
  }
}

export async function deleteReward(
  householdId: string,
  rewardId: string,
  admin: HouseholdMember
): Promise<void> {
  assertPermission(admin, 'rewards:manage', 'Only household Admins can delete rewards.');
  try {
    await deleteDoc(doc(db, 'households', householdId, 'rewards', rewardId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `households/${householdId}/rewards/${rewardId}`);
  }
}

export async function updateHouseholdSettings(
  household: Household,
  admin: HouseholdMember,
  patch: {
    name: string;
    targetQrk: number;
    feeCash: number;
    feeXfer: number;
    sweep: number;
  }
): Promise<void> {
  assertPermission(admin, 'household:manage_rules', 'Only household Admins can change economy rules.');
  const cleanName = sanitizeStr(patch.name, SCHEMA_LIMITS.HOUSEHOLD_NAME_MAX);
  const targetPlk = Math.max(
    SCHEMA_LIMITS.TARGET_MIN_PLK,
    Math.min(SCHEMA_LIMITS.TARGET_MAX_PLK, Math.round(patch.targetQrk * PLK_PER_QRK))
  );
  const feeCash = Math.max(0, Math.min(SCHEMA_LIMITS.FEE_MAX_PCT, Number(patch.feeCash) || 0));
  const feeXfer = Math.max(0, Math.min(SCHEMA_LIMITS.FEE_MAX_PCT, Number(patch.feeXfer) || 0));
  const sweep = Math.max(0, Math.min(SCHEMA_LIMITS.SWEEP_MAX_PCT, Number(patch.sweep) || 0));

  const batch = writeBatch(db);
  batch.update(doc(db, 'households', household.id), {
    name: cleanName,
    target: targetPlk,
    feeCash,
    feeXfer,
    sweep,
    updatedAt: serverTimestamp(),
  });

  if (cleanName !== household.name) {
    const activeCode = await fetchAdminInviteCode(household, admin);
    if (activeCode) {
      batch.update(doc(db, 'inviteCodes', activeCode), {
        householdName: cleanName,
      });
    }
  }

  const txId = makeId('tx');
  batch.set(doc(db, 'households', household.id, 'transactions', txId), {
    ...emptyTxBase(txId, 'rule', admin.uid, admin.displayName, 'approved', todayDateStr()),
    note: sanitizeStr(
      `Rules updated: ${cleanName}, target ${patch.targetQrk} QRK, sweep ${sweep}%, cash-out fee ${feeCash}%, transfer fee ${feeXfer}%`,
      SCHEMA_LIMITS.NOTE_MAX
    ),
  });

  try {
    await batch.commit();
    if (cleanName !== household.name) {
      void saveUserMembership(admin.uid, household.id, cleanName, admin.role).catch(() => {});
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `households/${household.id}`);
  }
}

export async function rotateInviteCode(
  household: Household,
  admin: HouseholdMember
): Promise<string> {
  assertPermission(admin, 'household:manage_invites', 'Only household Admins can rotate the invite code.');
  const adminUid = admin.uid;
  const previousCode = await fetchAdminInviteCode(household, admin);
  const newCode = generateInviteCode(8);
  const batch = writeBatch(db);
  if (previousCode) {
    batch.update(doc(db, 'inviteCodes', previousCode), {
      active: false,
    });
  }
  batch.set(doc(db, 'inviteCodes', newCode), {
    code: newCode,
    householdId: household.id,
    householdName: household.name,
    createdBy: adminUid,
    active: true,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'households', household.id, 'adminSecrets', 'invite'), {
    code: newCode,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'households', household.id), {
    inviteCode: ADMIN_ONLY_INVITE_SENTINEL,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    return newCode;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `households/${household.id}/adminSecrets/invite`);
  }
}

export async function updateMemberRole(
  household: Household,
  actor: HouseholdMember,
  memberId: string,
  role: MemberRole
): Promise<void> {
  assertPermission(actor, 'household:manage_members', 'Only household Admins can change member roles.');
  if (memberId === household.ownerId && role !== 'admin') {
    throw new Error('The household Owner must remain an Admin.');
  }
  try {
    await updateDoc(doc(db, 'households', household.id, 'members', memberId), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `households/${household.id}/members/${memberId}`);
  }
}

export async function updateMemberDisplayName(
  householdId: string,
  memberId: string,
  displayName: string,
  isSelf: boolean
): Promise<void> {
  const clean = sanitizeStr(displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX);
  if (!clean) return;
  const batch = writeBatch(db);
  batch.update(doc(db, 'households', householdId, 'members', memberId), {
    displayName: clean,
    updatedAt: serverTimestamp(),
  });
  if (isSelf) {
    batch.update(doc(db, 'users', memberId), {
      displayName: clean,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `households/${householdId}/members/${memberId}`);
  }
}

export async function removeHouseholdMember(
  household: Household,
  actor: HouseholdMember,
  memberId: string
): Promise<void> {
  assertPermission(actor, 'household:manage_members', 'Only household Admins can remove members.');
  if (memberId === household.ownerId) {
    throw new Error('The household Owner cannot be removed.');
  }
  try {
    await deleteDoc(doc(db, 'households', household.id, 'members', memberId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `households/${household.id}/members/${memberId}`);
  }
}

/** Explicit one-click sample ledger loader for Admins exploring an empty household (<= 6 docs) */
export async function seedSampleLedgerEntries(
  household: Household,
  admin: HouseholdMember,
  tasks: HouseholdTask[]
): Promise<void> {
  assertPermission(admin, 'sample:seed', 'Only household Admins can load a sample cycle.');
  const batch = writeBatch(db);
  const date = todayDateStr();

  const depId = makeId('tx');
  batch.set(doc(db, 'households', household.id, 'transactions', depId), {
    ...emptyTxBase(depId, 'deposit', admin.uid, admin.displayName, 'approved', date),
    incTotal: 500000,
    capex: 80000,
    opex: 360000,
    leftCents: 60000,
    note: 'Sample fortnightly household pay day',
  });

  const sampleTasks = tasks.filter((t) => t.active && !isRateTask(t)).slice(0, 4);
  for (const t of sampleTasks) {
    const id = makeId('tx');
    batch.set(doc(db, 'households', household.id, 'transactions', id), {
      ...emptyTxBase(id, 'earn', admin.uid, admin.displayName, 'pending', date),
      taskId: t.id,
      taskName: t.name,
      amt: t.amt,
      note: `Sample proof: ${t.proof}`,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `households/${household.id}/transactions`);
  }
}

function serializeTransactions(transactions: LedgerTransaction[]) {
  return transactions.map((t) => ({
    ...t,
    createdAt:
      t.createdAt && typeof t.createdAt.toDate === 'function'
        ? t.createdAt.toDate().toISOString()
        : null,
    updatedAt:
      t.updatedAt && typeof t.updatedAt.toDate === 'function'
        ? t.updatedAt.toDate().toISOString()
        : null,
    decidedAt:
      t.decidedAt && typeof t.decidedAt.toDate === 'function'
        ? t.decidedAt.toDate().toISOString()
        : null,
  }));
}

export async function exportEncryptedLedgerJson(
  household: Household,
  transactions: LedgerTransaction[],
  passphrase: string
): Promise<void> {
  const payload = JSON.stringify(
    {
      household: household.name,
      exportedAt: new Date().toISOString(),
      transactions: serializeTransactions(transactions),
    },
    null,
    2
  );
  const envelope = await encryptWithPassphrase(payload, passphrase);
  const blob = new Blob([JSON.stringify(envelope, null, 2)], {
    type: 'application/json',
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `molecular-ledger-${todayDateStr()}.enc.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export async function decryptEncryptedLedgerJson(
  fileText: string,
  passphrase: string
): Promise<{ household: string; exportedAt: string; transactions: LedgerTransaction[] }> {
  const parsed = JSON.parse(fileText) as EncryptedEnvelope;
  const decrypted = await decryptWithPassphrase(parsed, passphrase);
  return JSON.parse(decrypted) as {
    household: string;
    exportedAt: string;
    transactions: LedgerTransaction[];
  };
}

export function exportLedgerJson(household: Household, transactions: LedgerTransaction[]): void {
  const blob = new Blob(
    [
      JSON.stringify(
        {
          household: household.name,
          exportedAt: new Date().toISOString(),
          transactions: serializeTransactions(transactions),
        },
        null,
        2
      ),
    ],
    {
      type: 'application/json',
    }
  );
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `molecular-ledger-${todayDateStr()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Update the signed-in member's profile customization fields */
export async function updateMemberProfile(
  householdId: string,
  memberId: string,
  patch: {
    displayName: string;
    bio: string;
    colorIndex: number;
    avatarStyle: AvatarStyle;
    avatarData: string;
  }
): Promise<void> {
  const cleanName = sanitizeStr(patch.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX);
  if (!cleanName) throw new Error('Display name is required.');
  const cleanBio = sanitizeStr(patch.bio || '', SCHEMA_LIMITS.BIO_MAX);
  const cleanColor = Math.max(0, Math.min(7, Math.round(patch.colorIndex)));
  const cleanAvatar = (patch.avatarData || '').slice(0, SCHEMA_LIMITS.PHOTO_DATA_MAX);

  const batch = writeBatch(db);
  batch.update(doc(db, 'households', householdId, 'members', memberId), {
    displayName: cleanName,
    bio: cleanBio,
    colorIndex: cleanColor,
    avatarStyle: patch.avatarStyle,
    avatarData: cleanAvatar,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', memberId), {
    displayName: cleanName,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `households/${householdId}/members/${memberId}`);
  }
}

export async function proposeGoal(
  householdId: string,
  proposer: HouseholdMember,
  allMembers: HouseholdMember[],
  input: {
    title: string;
    description: string;
    scope: GoalScope;
    targetValue: number;
    unit: string;
    targetDate: string;
    rewardNote: string;
  },
  householdName = 'Household'
): Promise<void> {
  const title = sanitizeStr(input.title, SCHEMA_LIMITS.GOAL_TITLE_MAX);
  if (!title) throw new Error('Goal title is required.');
  const unit = sanitizeStr(input.unit || 'units', SCHEMA_LIMITS.GOAL_UNIT_MAX);
  const targetValue = Math.max(1, Math.min(1000000000, Math.round(Number(input.targetValue) || 0)));
  const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(input.targetDate) ? input.targetDate : '';

  // All active household members must approve every proposed goal
  const requiredApprovers = Array.from(
    new Set([proposer.uid, ...allMembers.map((m) => m.uid)])
  ).slice(0, 50);
  const autoApproved = requiredApprovers.length === 1;

  const id = makeId('goal');
  const payload = {
    id,
    title,
    description: sanitizeStr(input.description || '', SCHEMA_LIMITS.GOAL_DESC_MAX),
    scope: input.scope,
    ownerUid: proposer.uid,
    ownerName: sanitizeStr(proposer.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Member',
    targetValue,
    currentValue: 0,
    unit,
    targetDate,
    rewardNote: sanitizeStr(input.rewardNote || '', SCHEMA_LIMITS.GOAL_REWARD_NOTE_MAX),
    requiredApprovers,
    approvals: [proposer.uid],
    rejections: [] as string[],
    status: autoApproved ? 'active' : 'proposed',
    rejectionNote: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...(autoApproved ? { approvedAt: serverTimestamp() } : {}),
  };

  try {
    await setDoc(doc(db, 'households', householdId, 'goals', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `households/${householdId}/goals/${id}`);
  }
  if (!autoApproved) {
    void emitGoalProposedNotifications(
      { id: householdId, name: householdName },
      proposer,
      id,
      title,
      input.scope,
      targetDate,
      requiredApprovers,
      false
    );
  }
}

export async function approveGoal(
  householdId: string,
  goal: HouseholdGoal,
  voter: HouseholdMember,
  householdName = 'Household'
): Promise<'active' | 'proposed'> {
  if (goal.status !== 'proposed') {
    throw new Error('This goal is no longer awaiting approval.');
  }
  if (!goal.requiredApprovers.includes(voter.uid)) {
    throw new Error('You are not listed as a required approver for this goal.');
  }
  const nextApprovals = Array.from(new Set([...goal.approvals, voter.uid]));
  const allApproved = goal.requiredApprovers.every((uid) => nextApprovals.includes(uid));
  const nextStatus = allApproved ? 'active' : 'proposed';

  try {
    await updateDoc(doc(db, 'households', householdId, 'goals', goal.id), {
      approvals: nextApprovals,
      status: nextStatus,
      updatedAt: serverTimestamp(),
      ...(allApproved ? { approvedAt: serverTimestamp() } : {}),
    });
    void emitGoalVoteNotifications(
      { id: householdId, name: householdName },
      voter,
      goal,
      allApproved ? 'activated' : 'approved'
    );
    return nextStatus;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `households/${householdId}/goals/${goal.id}`);
  }
}

export async function declineGoal(
  householdId: string,
  goal: HouseholdGoal,
  voter: HouseholdMember,
  note: string,
  householdName = 'Household'
): Promise<void> {
  if (goal.status !== 'proposed') {
    throw new Error('This goal is no longer awaiting approval.');
  }
  if (!goal.requiredApprovers.includes(voter.uid)) {
    throw new Error('You are not listed as a required approver for this goal.');
  }
  const nextRejections = Array.from(new Set([...goal.rejections, voter.uid]));
  const cleanNote = sanitizeStr(note || '', SCHEMA_LIMITS.DECISION_NOTE_MAX);

  try {
    await updateDoc(doc(db, 'households', householdId, 'goals', goal.id), {
      rejections: nextRejections,
      status: 'declined',
      rejectionNote: cleanNote ? `${voter.displayName}: ${cleanNote}` : `${voter.displayName} requested changes`,
      updatedAt: serverTimestamp(),
    });
    void emitGoalVoteNotifications(
      { id: householdId, name: householdName },
      voter,
      goal,
      'declined',
      cleanNote
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `households/${householdId}/goals/${goal.id}`);
  }
}

export async function logGoalProgress(
  householdId: string,
  goal: HouseholdGoal,
  nextValue: number
): Promise<'active' | 'completed'> {
  const clamped = Math.max(0, Math.min(1000000000, Math.round(nextValue)));
  const isComplete = clamped >= goal.targetValue;
  const nextStatus = isComplete ? 'completed' : 'active';

  try {
    await updateDoc(doc(db, 'households', householdId, 'goals', goal.id), {
      currentValue: clamped,
      status: nextStatus,
      updatedAt: serverTimestamp(),
      ...(isComplete ? { completedAt: serverTimestamp() } : { completedAt: null }),
    });
    return nextStatus;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `households/${householdId}/goals/${goal.id}`);
  }
}

export async function reviseAndReproposeGoal(
  householdId: string,
  goal: HouseholdGoal,
  proposer: HouseholdMember,
  allMembers: HouseholdMember[],
  input: {
    title: string;
    description: string;
    targetValue: number;
    unit: string;
    targetDate: string;
    rewardNote: string;
  },
  householdName = 'Household'
): Promise<void> {
  const title = sanitizeStr(input.title, SCHEMA_LIMITS.GOAL_TITLE_MAX);
  if (!title) throw new Error('Goal title is required.');
  const unit = sanitizeStr(input.unit || 'units', SCHEMA_LIMITS.GOAL_UNIT_MAX);
  const targetValue = Math.max(1, Math.min(1000000000, Math.round(Number(input.targetValue) || 0)));
  const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(input.targetDate) ? input.targetDate : '';
  const requiredApprovers = Array.from(
    new Set([proposer.uid, ...allMembers.map((m) => m.uid)])
  ).slice(0, 50);
  const autoApproved = requiredApprovers.length === 1;

  try {
    await updateDoc(doc(db, 'households', householdId, 'goals', goal.id), {
      title,
      description: sanitizeStr(input.description || '', SCHEMA_LIMITS.GOAL_DESC_MAX),
      targetValue,
      currentValue: 0,
      unit,
      targetDate,
      rewardNote: sanitizeStr(input.rewardNote || '', SCHEMA_LIMITS.GOAL_REWARD_NOTE_MAX),
      requiredApprovers,
      approvals: [proposer.uid],
      rejections: [],
      status: autoApproved ? 'active' : 'proposed',
      rejectionNote: '',
      updatedAt: serverTimestamp(),
      ...(autoApproved ? { approvedAt: serverTimestamp() } : { approvedAt: null }),
    });
    if (!autoApproved) {
      void emitGoalProposedNotifications(
        { id: householdId, name: householdName },
        proposer,
        goal.id,
        title,
        goal.scope,
        targetDate,
        requiredApprovers,
        true
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `households/${householdId}/goals/${goal.id}`);
  }
}

export async function deleteGoal(
  householdId: string,
  goal: HouseholdGoal,
  actor: HouseholdMember
): Promise<void> {
  if (!canDeleteGoal(actor, goal)) {
    throw new Error('Only the goal creator or a household Admin can delete this goal.');
  }
  try {
    await deleteDoc(doc(db, 'households', householdId, 'goals', goal.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `households/${householdId}/goals/${goal.id}`);
  }
}

export async function updateHouseholdIcon(
  householdId: string,
  admin: HouseholdMember,
  patch: {
    iconType: HouseholdIconType;
    iconPreset: string;
    iconData: string;
  }
): Promise<void> {
  assertPermission(admin, 'household:rename_icon', 'Only household Admins can change the household icon.');
  try {
    await updateDoc(doc(db, 'households', householdId), {
      iconType: patch.iconType,
      iconPreset: sanitizeStr(patch.iconPreset || '', 32),
      iconData: (patch.iconData || '').slice(0, SCHEMA_LIMITS.PHOTO_DATA_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `households/${householdId}`);
  }
}

export async function updateHouseholdIdentity(
  household: Household,
  admin: HouseholdMember,
  patch: {
    name: string;
    iconType: HouseholdIconType;
    iconPreset: string;
    iconData: string;
  }
): Promise<void> {
  assertPermission(
    admin,
    'household:rename_icon',
    'Only household Admins can rename the household or change its icon.'
  );
  const cleanName = sanitizeStr(patch.name, SCHEMA_LIMITS.HOUSEHOLD_NAME_MAX);
  if (!cleanName) throw new Error('Household name is required.');

  const batch = writeBatch(db);
  batch.update(doc(db, 'households', household.id), {
    name: cleanName,
    iconType: patch.iconType,
    iconPreset: sanitizeStr(patch.iconPreset || '', 32),
    iconData: (patch.iconData || '').slice(0, SCHEMA_LIMITS.PHOTO_DATA_MAX),
    updatedAt: serverTimestamp(),
  });

  if (cleanName !== household.name) {
    const activeCode = await fetchAdminInviteCode(household, admin);
    if (activeCode) {
      batch.update(doc(db, 'inviteCodes', activeCode), {
        householdName: cleanName,
      });
    }
    const txId = makeId('tx');
    batch.set(doc(db, 'households', household.id, 'transactions', txId), {
      ...emptyTxBase(txId, 'rule', admin.uid, admin.displayName, 'approved', todayDateStr()),
      note: sanitizeStr(
        `Household renamed from "${household.name}" to "${cleanName}"`,
        SCHEMA_LIMITS.NOTE_MAX
      ),
    });
  }

  try {
    await batch.commit();
    if (cleanName !== household.name) {
      void saveUserMembership(admin.uid, household.id, cleanName, admin.role).catch(() => {});
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `households/${household.id}`);
  }
}

export async function proposePoolReset(
  household: Household,
  proposer: HouseholdMember,
  allMembers: HouseholdMember[],
  economy: DerivedEconomy,
  rationale: string,
  hasOpenProposal: boolean
): Promise<'proposed' | 'approved'> {
  assertPermission(proposer, 'pool:reset_vote', 'Only household Admins can propose a pool reset.');
  if (hasOpenProposal) {
    throw new Error('There is already an active pool reset vote awaiting Admin decisions.');
  }
  const cleanRationale = sanitizeStr(rationale, SCHEMA_LIMITS.POOL_RESET_RATIONALE_MAX);
  if (!cleanRationale) {
    throw new Error('A clear rationale is required before proposing a pool reset.');
  }
  if (economy.poolCents <= 0) {
    throw new Error('The reward pool is already at $0.00.');
  }

  const requiredApprovers = Array.from(
    new Set([
      proposer.uid,
      ...allMembers.filter((m) => m.role === 'admin').map((m) => m.uid),
    ])
  ).slice(0, 50);

  const resetId = makeId('pr');
  const poolSnapshotCents = Math.max(0, Math.round(economy.poolCents));
  const autoExecute = requiredApprovers.length === 1;

  if (autoExecute) {
    const ledgerTxId = makeId('tx');
    const batch = writeBatch(db);
    batch.set(doc(db, 'households', household.id, 'poolResets', resetId), {
      id: resetId,
      status: 'approved',
      rationale: cleanRationale,
      proposedBy: proposer.uid,
      proposedByName: sanitizeStr(proposer.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Admin',
      poolSnapshotCents,
      requiredApprovers,
      approvals: [proposer.uid],
      rejections: [],
      rejectionNote: '',
      ledgerTxId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      executedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'households', household.id, 'transactions', ledgerTxId), {
      ...emptyTxBase(ledgerTxId, 'pool_reset', proposer.uid, proposer.displayName, 'approved', todayDateStr()),
      poolResetId: resetId,
      leftCents: poolSnapshotCents,
      note: cleanRationale,
    });
    try {
      await batch.commit();
      return 'approved';
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `households/${household.id}/poolResets/${resetId}`);
    }
  }

  try {
    await setDoc(doc(db, 'households', household.id, 'poolResets', resetId), {
      id: resetId,
      status: 'proposed',
      rationale: cleanRationale,
      proposedBy: proposer.uid,
      proposedByName: sanitizeStr(proposer.displayName, SCHEMA_LIMITS.DISPLAY_NAME_MAX) || 'Admin',
      poolSnapshotCents,
      requiredApprovers,
      approvals: [proposer.uid],
      rejections: [],
      rejectionNote: '',
      ledgerTxId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `households/${household.id}/poolResets/${resetId}`);
  }

  void emitPoolResetProposedNotifications(
    household,
    proposer,
    resetId,
    requiredApprovers,
    poolSnapshotCents,
    cleanRationale
  );
  return 'proposed';
}

export async function approvePoolReset(
  household: Household,
  proposal: PoolResetProposal,
  voter: HouseholdMember,
  economy: DerivedEconomy
): Promise<'proposed' | 'approved'> {
  assertPermission(voter, 'pool:reset_vote', 'Only household Admins can vote on pool resets.');
  if (proposal.status !== 'proposed') {
    throw new Error('This pool reset proposal is no longer open for voting.');
  }
  if (!proposal.requiredApprovers.includes(voter.uid)) {
    throw new Error('You are not on the Admin voter roster for this proposal.');
  }
  if (proposal.approvals.includes(voter.uid)) {
    throw new Error('You have already approved this pool reset proposal.');
  }

  const nextApprovals = Array.from(new Set([...proposal.approvals, voter.uid]));
  const isUnanimous = proposal.requiredApprovers.every((uid) => nextApprovals.includes(uid));
  const resetRef = doc(db, 'households', household.id, 'poolResets', proposal.id);

  if (isUnanimous) {
    const clearedCents = Math.max(0, Math.round(economy.poolCents));
    const ledgerTxId = makeId('tx');
    const batch = writeBatch(db);
    batch.update(resetRef, {
      approvals: nextApprovals,
      status: 'approved',
      ledgerTxId,
      executedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'households', household.id, 'transactions', ledgerTxId), {
      ...emptyTxBase(ledgerTxId, 'pool_reset', voter.uid, voter.displayName, 'approved', todayDateStr()),
      poolResetId: proposal.id,
      leftCents: clearedCents,
      note: sanitizeStr(proposal.rationale, SCHEMA_LIMITS.NOTE_MAX),
      decisionNote: sanitizeStr(
        `Unanimous Admin approval (${nextApprovals.length}/${proposal.requiredApprovers.length})`,
        SCHEMA_LIMITS.DECISION_NOTE_MAX
      ),
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `households/${household.id}/poolResets/${proposal.id}`);
    }
    void emitPoolResetDecisionNotifications(
      household,
      voter,
      proposal.id,
      proposal.requiredApprovers,
      'approved',
      clearedCents,
      proposal.rationale
    );
    return 'approved';
  }

  try {
    await updateDoc(resetRef, {
      approvals: nextApprovals,
      status: 'proposed',
      updatedAt: serverTimestamp(),
    });
    return 'proposed';
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `households/${household.id}/poolResets/${proposal.id}`);
  }
}

export async function declinePoolReset(
  household: Household,
  proposal: PoolResetProposal,
  voter: HouseholdMember,
  note = ''
): Promise<void> {
  assertPermission(voter, 'pool:reset_vote', 'Only household Admins can vote on pool resets.');
  if (proposal.status !== 'proposed') {
    throw new Error('This pool reset proposal is no longer open for voting.');
  }
  if (!proposal.requiredApprovers.includes(voter.uid)) {
    throw new Error('You are not on the Admin voter roster for this proposal.');
  }

  const nextRejections = Array.from(new Set([...proposal.rejections, voter.uid]));
  const cleanNote = sanitizeStr(note, SCHEMA_LIMITS.DECISION_NOTE_MAX);
  try {
    await updateDoc(doc(db, 'households', household.id, 'poolResets', proposal.id), {
      rejections: nextRejections,
      status: 'rejected',
      rejectionNote: cleanNote,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `households/${household.id}/poolResets/${proposal.id}`);
  }
  void emitPoolResetDecisionNotifications(
    household,
    voter,
    proposal.id,
    proposal.requiredApprovers,
    'rejected',
    proposal.poolSnapshotCents,
    proposal.rationale,
    cleanNote
  );
}

export async function cancelPoolReset(
  household: Household,
  proposal: PoolResetProposal,
  actor: HouseholdMember
): Promise<void> {
  if (!canCancelPoolReset(actor, proposal)) {
    throw new Error('Only the proposing Admin can cancel an open pool reset proposal.');
  }
  try {
    await updateDoc(doc(db, 'households', household.id, 'poolResets', proposal.id), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `households/${household.id}/poolResets/${proposal.id}`);
  }
  void emitPoolResetDecisionNotifications(
    household,
    actor,
    proposal.id,
    proposal.requiredApprovers,
    'cancelled',
    proposal.poolSnapshotCents,
    proposal.rationale
  );
}




