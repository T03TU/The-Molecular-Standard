import type {
  HouseholdGoal,
  HouseholdMember,
  LedgerTransaction,
  MemberRole,
  PoolResetProposal,
  TxType,
} from '../types';

/**
 * Granular permissions used across UI gating, service guards, and the
 * Role Permissions Matrix inside Settings → Members.
 * Authoritative enforcement always runs in firestore.rules.
 */
export type Permission =
  | 'treasury:manage'
  | 'transactions:approve'
  | 'transactions:submit'
  | 'transactions:cancel_own'
  | 'household:rename_icon'
  | 'household:manage_rules'
  | 'household:manage_invites'
  | 'household:manage_members'
  | 'tasks:manage'
  | 'rewards:manage'
  | 'ledger:view'
  | 'ledger:export'
  | 'goals:propose'
  | 'goals:vote'
  | 'goals:moderate'
  | 'pool:reset_vote'
  | 'profile:manage_own'
  | 'sample:seed';

const MEMBER_PERMISSIONS: ReadonlySet<Permission> = new Set<Permission>([
  'transactions:submit',
  'transactions:cancel_own',
  'ledger:view',
  'goals:propose',
  'goals:vote',
  'profile:manage_own',
]);

const ADMIN_PERMISSIONS: ReadonlySet<Permission> = new Set<Permission>([
  ...MEMBER_PERMISSIONS,
  'treasury:manage',
  'transactions:approve',
  'household:rename_icon',
  'household:manage_rules',
  'household:manage_invites',
  'household:manage_members',
  'tasks:manage',
  'rewards:manage',
  'ledger:export',
  'goals:moderate',
  'pool:reset_vote',
  'sample:seed',
]);

export const ROLE_PERMISSIONS: Record<MemberRole, ReadonlySet<Permission>> = {
  admin: ADMIN_PERMISSIONS,
  member: MEMBER_PERMISSIONS,
};

export interface PermissionMatrixEntry {
  permission: Permission;
  label: string;
  category: 'Household' | 'Economy & Treasury' | 'Catalog & Tasks' | 'Goals & Profile';
  admin: boolean;
  member: boolean;
  note?: string;
}

export const PERMISSION_MATRIX: ReadonlyArray<PermissionMatrixEntry> = [
  {
    permission: 'household:rename_icon',
    label: 'Rename household & change custom icon',
    category: 'Household',
    admin: true,
    member: false,
  },
  {
    permission: 'household:manage_invites',
    label: 'View, copy & rotate household invite code',
    category: 'Household',
    admin: true,
    member: false,
  },
  {
    permission: 'household:manage_members',
    label: 'Promote/demote roles & remove members',
    category: 'Household',
    admin: true,
    member: false,
    note: 'Owner role is permanent and cannot be removed or demoted.',
  },
  {
    permission: 'household:manage_rules',
    label: 'Edit cycle target, sweep % & fees',
    category: 'Economy & Treasury',
    admin: true,
    member: false,
  },
  {
    permission: 'treasury:manage',
    label: 'Record pay days, close cycles & vault withdrawals',
    category: 'Economy & Treasury',
    admin: true,
    member: false,
  },
  {
    permission: 'transactions:approve',
    label: 'Approve or decline claims, cash-outs & transfers',
    category: 'Economy & Treasury',
    admin: true,
    member: false,
    note: 'Admins cannot approve or decline their own tasks, rewards, cash-outs, or transfers.',
  },
  {
    permission: 'pool:reset_vote',
    label: 'Propose & vote to reset the reward pool to $0.00',
    category: 'Economy & Treasury',
    admin: true,
    member: false,
    note: 'Requires unanimous approval from all Admins and a written rationale. Keeps member balances and vault intact.',
  },
  {
    permission: 'transactions:submit',
    label: 'Claim tasks, redeem rewards & request cash-outs',
    category: 'Economy & Treasury',
    admin: true,
    member: true,
  },
  {
    permission: 'transactions:cancel_own',
    label: 'Cancel own pending requests',
    category: 'Economy & Treasury',
    admin: true,
    member: true,
  },
  {
    permission: 'ledger:view',
    label: 'View shared household ledger',
    category: 'Economy & Treasury',
    admin: true,
    member: true,
  },
  {
    permission: 'ledger:export',
    label: 'Export ledger JSON backup & load sample cycle',
    category: 'Economy & Treasury',
    admin: true,
    member: false,
  },
  {
    permission: 'tasks:manage',
    label: 'Create, edit & delete tasks',
    category: 'Catalog & Tasks',
    admin: true,
    member: false,
  },
  {
    permission: 'rewards:manage',
    label: 'Create, edit & delete custom rewards',
    category: 'Catalog & Tasks',
    admin: true,
    member: false,
  },
  {
    permission: 'goals:propose',
    label: 'Propose personal & shared goals',
    category: 'Goals & Profile',
    admin: true,
    member: true,
  },
  {
    permission: 'goals:vote',
    label: 'Approve or request changes on goals',
    category: 'Goals & Profile',
    admin: true,
    member: true,
    note: 'All members must approve every proposed goal.',
  },
  {
    permission: 'goals:moderate',
    label: 'Delete any household goal',
    category: 'Goals & Profile',
    admin: true,
    member: false,
    note: 'Members can delete goals they created.',
  },
  {
    permission: 'profile:manage_own',
    label: 'Customise own name, bio, avatar & app theme',
    category: 'Goals & Profile',
    admin: true,
    member: true,
  },
];

export const ROLE_LABELS: Record<MemberRole, string> = {
  admin: 'Admin',
  member: 'Member',
};

export function isAdminRole(member: Pick<HouseholdMember, 'role'> | null | undefined): boolean {
  return member?.role === 'admin';
}

export function hasPermission(
  member: Pick<HouseholdMember, 'role'> | null | undefined,
  permission: Permission
): boolean {
  if (!member) return false;
  return ROLE_PERMISSIONS[member.role]?.has(permission) ?? false;
}

export function assertPermission(
  member: Pick<HouseholdMember, 'role'> | null | undefined,
  permission: Permission,
  customMessage?: string
): void {
  if (!hasPermission(member, permission)) {
    throw new Error(
      customMessage || 'Admin role required: your current account does not have permission for this action.'
    );
  }
}

export const PEER_REVIEWED_TX_TYPES: ReadonlySet<TxType> = new Set<TxType>([
  'earn',
  'reward',
  'cashout',
  'transfer',
]);

export function isPeerReviewedTxType(type: TxType): boolean {
  return PEER_REVIEWED_TX_TYPES.has(type);
}

export function isSelfApprovalBlocked(
  actor: Pick<HouseholdMember, 'uid' | 'role'> | null | undefined,
  tx: Pick<LedgerTransaction, 'by' | 'type' | 'status'>
): boolean {
  if (!actor || tx.status !== 'pending') return false;
  return (
    hasPermission(actor, 'transactions:approve') &&
    isPeerReviewedTxType(tx.type) &&
    tx.by === actor.uid
  );
}

export function canDecideTransaction(
  actor: Pick<HouseholdMember, 'uid' | 'role'> | null | undefined,
  tx: Pick<LedgerTransaction, 'by' | 'type' | 'status'>
): boolean {
  if (!actor || tx.status !== 'pending') return false;
  if (!hasPermission(actor, 'transactions:approve')) return false;
  if (isPeerReviewedTxType(tx.type) && tx.by === actor.uid) return false;
  return true;
}

export function canCancelTransaction(
  member: Pick<HouseholdMember, 'uid' | 'role'> | null | undefined,
  tx: Pick<LedgerTransaction, 'by' | 'status'>
): boolean {
  if (!member || tx.status !== 'pending') return false;
  return hasPermission(member, 'transactions:cancel_own') && tx.by === member.uid;
}

export function canManageMember(
  actor: Pick<HouseholdMember, 'uid' | 'role'> | null | undefined,
  target: Pick<HouseholdMember, 'uid'>,
  ownerId: string
): boolean {
  if (!hasPermission(actor, 'household:manage_members')) return false;
  return target.uid !== ownerId;
}

export function canDeleteGoal(
  member: Pick<HouseholdMember, 'uid' | 'role'> | null | undefined,
  goal: Pick<HouseholdGoal, 'ownerUid'>
): boolean {
  if (!member) return false;
  return goal.ownerUid === member.uid || hasPermission(member, 'goals:moderate');
}

export function canVoteOnGoal(
  member: Pick<HouseholdMember, 'uid' | 'role'> | null | undefined,
  goal: Pick<HouseholdGoal, 'status' | 'requiredApprovers' | 'approvals'>
): boolean {
  if (!member || !hasPermission(member, 'goals:vote')) return false;
  return (
    goal.status === 'proposed' &&
    goal.requiredApprovers.includes(member.uid) &&
    !goal.approvals.includes(member.uid)
  );
}

export function canLogGoalProgress(
  member: Pick<HouseholdMember, 'uid'> | null | undefined,
  goal: Pick<HouseholdGoal, 'status' | 'scope' | 'ownerUid'>
): boolean {
  if (!member) return false;
  return (
    (goal.status === 'active' || goal.status === 'completed') &&
    (goal.scope === 'shared' || goal.ownerUid === member.uid)
  );
}

export function canVoteOnPoolReset(
  actor: Pick<HouseholdMember, 'uid' | 'role'> | null | undefined,
  proposal: Pick<PoolResetProposal, 'status' | 'requiredApprovers' | 'approvals'>
): boolean {
  if (!actor || !hasPermission(actor, 'pool:reset_vote')) return false;
  return (
    proposal.status === 'proposed' &&
    proposal.requiredApprovers.includes(actor.uid) &&
    !proposal.approvals.includes(actor.uid)
  );
}

export function canCancelPoolReset(
  actor: Pick<HouseholdMember, 'uid' | 'role'> | null | undefined,
  proposal: Pick<PoolResetProposal, 'status' | 'proposedBy'>
): boolean {
  if (!actor || !hasPermission(actor, 'pool:reset_vote')) return false;
  return proposal.status === 'proposed' && proposal.proposedBy === actor.uid;
}
