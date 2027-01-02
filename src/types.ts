import type { Timestamp } from 'firebase/firestore';

export type MemberRole = 'admin' | 'member';
export type PaydayFrequency = 'weekly' | 'fortnightly' | 'monthly';
export type TaskLimit = 'day' | 'any';
export type TaskRewardMode = 'fixed' | 'rate';
export type TaskRateCurrency = 'qrk' | 'nzd';
export type TxType =
  | 'deposit'
  | 'adhoc'
  | 'earn'
  | 'cashout'
  | 'reward'
  | 'transfer'
  | 'close'
  | 'vault'
  | 'rule'
  | 'pool_reset';
export type TxStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';
export type PoolResetStatus = 'proposed' | 'approved' | 'rejected' | 'cancelled';

export type AppView =
  | 'dashboard'
  | 'goals'
  | 'earn'
  | 'redeem'
  | 'ledger'
  | 'treasury'
  | 'settings'
  | 'guide'
  | 'notifications';

export type AvatarStyle = 'photo' | 'custom' | 'initials';
export type GoalScope = 'personal' | 'shared';
export type GoalStatus = 'proposed' | 'active' | 'completed' | 'declined';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  activeHouseholdId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserMembership {
  householdId: string;
  householdName: string;
  role: MemberRole;
  joinedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface HouseholdSummary {
  household: Household;
  member: HouseholdMember;
}

export interface InviteCodeDoc {
  code: string;
  householdId: string;
  householdName: string;
  createdBy: string;
  active: boolean;
  createdAt?: Timestamp;
}

export type HouseholdIconType = 'default' | 'preset' | 'custom';

export interface Household {
  id: string;
  name: string;
  inviteCode: string;
  ownerId: string;
  target: number; // integer Plancks
  feeCash: number; // 0..50 %
  feeXfer: number; // 0..50 %
  sweep: number; // 0..100 %
  paydayFrequency?: PaydayFrequency;
  iconType?: HouseholdIconType;
  iconPreset?: string;
  iconData?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface HouseholdMember {
  uid: string;
  displayName: string;
  photoURL: string;
  role: MemberRole;
  colorIndex: number; // 0..7
  joinedViaCode: string;
  bio?: string;
  avatarData?: string;
  avatarStyle?: AvatarStyle;
  joinedAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface HouseholdGoal {
  id: string;
  title: string;
  description: string;
  scope: GoalScope;
  ownerUid: string;
  ownerName: string;
  targetValue: number;
  currentValue: number;
  unit: string;
  targetDate: string; // YYYY-MM-DD or ''
  rewardNote: string;
  requiredApprovers: string[];
  approvals: string[];
  rejections: string[];
  status: GoalStatus;
  rejectionNote: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  approvedAt?: Timestamp | null;
  completedAt?: Timestamp | null;
}

export interface HouseholdTask {
  id: string;
  name: string;
  amt: number; // integer Plancks (fixed reward, or nominal reference >= 100 for rate tasks)
  limit: TaskLimit;
  proof: string;
  category: string;
  active: boolean;
  rewardMode?: TaskRewardMode; // defaults to 'fixed' for legacy tasks
  rateCurrency?: TaskRateCurrency; // 'qrk' | 'nzd' when rewardMode === 'rate'
  rateValue?: number; // integer Plancks/unit (qrk) or integer NZD cents/unit (nzd)
  rateUnit?: string; // e.g. 'km', 'gym session', 'hour'
  maxQty?: number; // 0 = no cap, else max decimal units per claim
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface HouseholdReward {
  id: string;
  title: string;
  description: string;
  costPlk: number; // integer Plancks
  category: string;
  cashBackedCents: number; // integer NZD cents (0 = perk/experience)
  active: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LedgerTransaction {
  id: string;
  type: TxType;
  by: string;
  byName: string;
  status: TxStatus;
  date: string; // YYYY-MM-DD
  note: string;
  proofUrl: string;
  photoData: string;
  amt: number; // Plancks
  feePlk: number; // Plancks
  targetUid: string;
  targetName: string;
  taskId: string;
  taskName: string;
  quantity?: number;
  rateUnit?: string;
  rateCurrency?: '' | TaskRateCurrency;
  rateValue?: number;
  rateNzdCents?: number;
  rewardId: string;
  rewardTitle: string;
  poolResetId?: string;
  incTotal: number; // cents
  capex: number; // cents
  opex: number; // cents
  leftCents: number; // cents
  netCents: number; // cents
  feeCents: number; // cents
  sweptCents: number; // cents
  vaultCents: number; // cents
  decidedBy: string;
  decidedByName: string;
  decisionNote: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  decidedAt?: Timestamp | null;
}

export interface PoolResetProposal {
  id: string;
  status: PoolResetStatus;
  rationale: string;
  proposedBy: string;
  proposedByName: string;
  poolSnapshotCents: number;
  requiredApprovers: string[];
  approvals: string[];
  rejections: string[];
  rejectionNote: string;
  ledgerTxId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  executedAt?: Timestamp | null;
}

export interface DerivedEconomy {
  poolCents: number;
  vaultCents: number;
  balances: Record<string, number>; // uid -> Plancks
  pendingOutflows: Record<string, number>; // uid -> Plancks reserved in pending requests
  pendingVaultCents: number;
  redeemedPlk: number;
  supplyPlk: number;
  basePlk: number;
  rateCentsPerPlk: number; // NZD cents per single Planck
  nclValueCents: number; // NZD cents per 1 NCL (100 QRK = 10,000 PLK)
  sweepableCents: number;
  unclaimedPct: number;
  memberShares: Array<{
    uid: string;
    displayName: string;
    colorIndex: number;
    balPlk: number;
    availablePlk: number;
    nzdCents: number;
    claimPct: number;
  }>;
  hasNegativeWarning: boolean;
}

/** Bounds synchronized verbatim with firebase-blueprint.json & firestore.rules */
export const SCHEMA_LIMITS = {
  DISPLAY_NAME_MAX: 60,
  BIO_MAX: 140,
  HOUSEHOLD_NAME_MAX: 80,
  INVITE_CODE_MIN: 6,
  INVITE_CODE_MAX: 12,
  TASK_NAME_MAX: 80,
  TASK_PROOF_MAX: 160,
  CATEGORY_MAX: 40,
  REWARD_TITLE_MAX: 80,
  REWARD_DESC_MAX: 240,
  GOAL_TITLE_MAX: 80,
  GOAL_DESC_MAX: 300,
  GOAL_UNIT_MAX: 24,
  GOAL_REWARD_NOTE_MAX: 160,
  NOTE_MAX: 300,
  POOL_RESET_RATIONALE_MAX: 300,
  PROOF_URL_MAX: 300,
  DECISION_NOTE_MAX: 200,
  PHOTO_DATA_MAX: 80000,
  TARGET_MIN_PLK: 10000, // 100 QRK
  TARGET_MAX_PLK: 1000000000,
  TASK_AMT_MIN_PLK: 100, // 1 QRK
  TASK_AMT_MAX_PLK: 100000000,
  TASK_RATE_UNIT_MAX: 24,
  TASK_RATE_VALUE_MIN: 1,
  TASK_RATE_VALUE_MAX: 100000000,
  TASK_QTY_MAX: 1000000,
  TASK_RATE_NZD_CENTS_MAX: 1000000000,
  REWARD_COST_MIN_PLK: 100, // 1 QRK
  REWARD_COST_MAX_PLK: 100000000,
  FEE_MAX_PCT: 50,
  SWEEP_MAX_PCT: 100,
  NOTIF_TITLE_MAX: 120,
  NOTIF_MESSAGE_MAX: 400,
  NOTIF_RATE_TEXT_MAX: 32,
} as const;

export type NotificationCategory =
  | 'goals'
  | 'treasury'
  | 'approvals'
  | 'exchange_rates'
  | 'claims'
  | 'system';

export type NotificationPriority = 'critical' | 'high' | 'normal' | 'low';
export type NotificationPrioritySetting = NotificationPriority | 'disabled';

export type NotificationPreferenceKey =
  | 'personalGoalReminder'
  | 'sharedGoalReminder'
  | 'paydayReminder'
  | 'treasuryIncome'
  | 'transactionApproval'
  | 'taskApproval'
  | 'exchangeRateUpdate'
  | 'newClaim'
  | 'claimStatusUpdate';

export type NotificationType =
  | 'personal_goal_reminder'
  | 'shared_goal_reminder'
  | 'goal_approval_needed'
  | 'goal_status_update'
  | 'payday_reminder'
  | 'treasury_income'
  | 'transaction_approval'
  | 'task_approval'
  | 'transaction_status_update'
  | 'exchange_rate_update'
  | 'new_claim'
  | 'claim_status_update'
  | 'system';

export type NotificationReferenceType =
  | 'goal'
  | 'transaction'
  | 'claim'
  | 'household'
  | 'exchange_rate'
  | 'system';

export type NotificationActionStatus =
  | 'none'
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'dismissed';

export type ExchangeRatePair = 'QRK/NZD' | 'NCL/NZD';
export type ExchangeRateDirection = 'both' | 'increase' | 'decrease';

export interface AppNotification {
  id: string;
  userId: string;
  householdId: string;
  householdName: string;
  category: NotificationCategory;
  notificationType: NotificationType;
  title: string;
  message: string;
  referenceId: string;
  referenceType: NotificationReferenceType;
  isRead: boolean;
  requiresAction: boolean;
  actionStatus: NotificationActionStatus;
  actionUrl: AppView;
  priority: NotificationPriority;
  actorUid: string;
  actorName: string;
  amountCents: number;
  amountPlk: number;
  prevRateText: string;
  nextRateText: string;
  pctChange: number;
  dueDate: string; // YYYY-MM-DD or ''
  createdAt?: Timestamp | null;
  readAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface NotificationPreferences {
  categoryPriorities: Record<NotificationPreferenceKey, NotificationPrioritySetting>;
  channels: {
    inApp: boolean;
    push: boolean;
    email: boolean;
  };
  goalReminderDays: number[]; // subset of [7, 3, 1, 0]
  paydayReminderDays: number; // 0..14
  customPaydayDays: number; // 0 = follow household schedule, else 1..90
  exchangeRate: {
    enabledPairs: ExchangeRatePair[];
    thresholdPct: number; // 0.1..50
    direction: ExchangeRateDirection;
  };
  centre: {
    sortBy: 'priority' | 'chronological';
    prioritiseImportant: boolean;
    groupLowPriority: boolean;
    separateCriticalHigh: boolean;
  };
  updatedAt?: Timestamp | null;
}
