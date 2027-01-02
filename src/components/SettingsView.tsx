import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { Check, Copy, Eye, EyeOff, ImagePlus, RefreshCw, Shield, ShieldCheck, Trash2, UserMinus } from 'lucide-react';
import {
  MEMBER_COLORS,
  PLK_PER_QRK,
  formatNzd,
  formatQrk,
  formatQty,
  formatTaskRate,
  isRateTask,
  shrinkProofImage,
} from '../lib/economy';
import { CurrencyValue } from './CurrencyValue';
import { DualCurrencyInput } from './DualCurrencyInput';
import { maskEmail } from '../lib/crypto';
import { friendlyFirestoreMessage } from '../lib/firebase';
import {
  deleteReward,
  deleteTask,
  fetchAdminInviteCode,
  leaveHousehold,
  removeHouseholdMember,
  rotateInviteCode,
  saveReward,
  saveTask,
  updateHouseholdIdentity,
  updateHouseholdSettings,
  updateMemberProfile,
  updateMemberRole,
} from '../lib/householdService';
import type { CustomThemeDefinition, ThemeId } from '../lib/theme';
import { findFontOption, type FontPreference } from '../lib/fonts';
import {
  PERMISSION_MATRIX,
  ROLE_LABELS,
  canManageMember,
  hasPermission,
} from '../lib/rbac';
import type {
  AvatarStyle,
  Household,
  HouseholdIconType,
  HouseholdMember,
  HouseholdReward,
  HouseholdTask,
  TaskLimit,
  TaskRateCurrency,
  TaskRewardMode,
} from '../types';
import { SCHEMA_LIMITS } from '../types';
import { HOUSEHOLD_ICON_PRESETS, HouseholdIcon } from './HouseholdIcon';
import { MemberAvatar } from './MemberAvatar';
import { PWAInstallButton } from './PWAInstallButton';
import { AppLockSettingsCard } from './AppLockSettingsCard';
import { ThemeStudio } from './ThemeStudio';
import { FontStudio } from './FontStudio';

interface SettingsViewProps {
  user: User;
  household: Household;
  currentMember: HouseholdMember;
  members: HouseholdMember[];
  tasks: HouseholdTask[];
  rewards: HouseholdReward[];
  theme: ThemeId;
  customThemes: CustomThemeDefinition[];
  fontPref: FontPreference;
  initialTab?: SettingsTab;
  onThemeChange: (next: ThemeId, overrideList?: CustomThemeDefinition[]) => void;
  onCustomThemesChange: (next: CustomThemeDefinition[]) => void;
  onFontChange: (next: FontPreference) => void;
  onLeftHousehold: () => void;
  onLockNow: () => void;
  onLockConfigChanged: () => void;
  notify: (msg: string, tone?: 'gold' | 'error' | 'sage') => void;
}

export type SettingsTab =
  | 'household'
  | 'profile'
  | 'appearance'
  | 'members'
  | 'rules'
  | 'tasks'
  | 'rewards';

export function SettingsView({
  user,
  household,
  currentMember,
  members,
  tasks,
  rewards,
  theme,
  customThemes,
  fontPref,
  initialTab,
  onThemeChange,
  onCustomThemesChange,
  onFontChange,
  onLeftHousehold,
  onLockNow,
  onLockConfigChanged,
  notify,
}: SettingsViewProps) {
  const canRenameIcon = hasPermission(currentMember, 'household:rename_icon');
  const canManageInvites = hasPermission(currentMember, 'household:manage_invites');
  const canManageMembers = hasPermission(currentMember, 'household:manage_members');
  const canManageRules = hasPermission(currentMember, 'household:manage_rules');
  const canManageTasks = hasPermission(currentMember, 'tasks:manage');
  const canManageRewards = hasPermission(currentMember, 'rewards:manage');
  const isAdmin = canManageRules || canManageTasks || canManageRewards || canManageMembers;
  const [tab, setTab] = useState<SettingsTab>(initialTab || 'household');

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (
      (tab === 'rules' && !canManageRules) ||
      (tab === 'tasks' && !canManageTasks) ||
      (tab === 'rewards' && !canManageRewards)
    ) {
      setTab('household');
    }
  }, [tab, canManageRules, canManageTasks, canManageRewards]);

  // Profile customization state
  const [myName, setMyName] = useState(currentMember.displayName);
  const [myBio, setMyBio] = useState(currentMember.bio || '');
  const [myColor, setMyColor] = useState(currentMember.colorIndex ?? 0);
  const [myAvatarStyle, setMyAvatarStyle] = useState<AvatarStyle>(
    currentMember.avatarStyle || (currentMember.avatarData ? 'custom' : currentMember.photoURL ? 'photo' : 'initials')
  );
  const [myAvatarData, setMyAvatarData] = useState(currentMember.avatarData || '');
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [showEmail, setShowEmail] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [adminInviteCode, setAdminInviteCode] = useState('');
  const [inviteLoading, setInviteLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!canManageInvites) {
      setAdminInviteCode('');
      return;
    }
    setInviteLoading(true);
    fetchAdminInviteCode(household, currentMember)
      .then((code) => {
        if (active) setAdminInviteCode(code);
      })
      .catch(() => {
        if (active) setAdminInviteCode('');
      })
      .finally(() => {
        if (active) setInviteLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canManageInvites, household, currentMember]);

  // Household identity state
  const [hhName, setHhName] = useState(household.name);
  const [hhIconType, setHhIconType] = useState<HouseholdIconType>(household.iconType || 'default');
  const [hhIconPreset, setHhIconPreset] = useState(household.iconPreset || 'home');
  const [hhIconData, setHhIconData] = useState(household.iconData || '');
  const [hhIconLoading, setHhIconLoading] = useState(false);
  const [savingIdentity, setSavingIdentity] = useState(false);

  // Rules state
  const [targetQrk, setTargetQrk] = useState(String(household.target / PLK_PER_QRK));
  const [sweep, setSweep] = useState(String(household.sweep));
  const [feeCash, setFeeCash] = useState(String(household.feeCash));
  const [feeXfer, setFeeXfer] = useState(String(household.feeXfer));
  const [savingRules, setSavingRules] = useState(false);

  useEffect(() => {
    setHhName(household.name);
    setHhIconType(household.iconType || 'default');
    setHhIconPreset(household.iconPreset || 'home');
    setHhIconData(household.iconData || '');
  }, [household.name, household.iconType, household.iconPreset, household.iconData]);

  // Task form state
  const [editTaskId, setEditTaskId] = useState<string | undefined>();
  const [tName, setTName] = useState('');
  const [tRewardMode, setTRewardMode] = useState<TaskRewardMode>('fixed');
  const [tQrk, setTQrk] = useState('50');
  const [tRateCurrency, setTRateCurrency] = useState<TaskRateCurrency>('nzd');
  const [tRateAmount, setTRateAmount] = useState('3.00');
  const [tRateUnit, setTRateUnit] = useState('km');
  const [tMaxQty, setTMaxQty] = useState('');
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

  async function handleAvatarUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarLoading(true);
    try {
      const compressed = await shrinkProofImage(file);
      if (!compressed) {
        notify('Could not process that image. Please try a smaller JPG or PNG.', 'error');
        return;
      }
      setMyAvatarData(compressed);
      setMyAvatarStyle('custom');
    } finally {
      setAvatarLoading(false);
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateMemberProfile(household.id, currentMember.uid, {
        displayName: myName,
        bio: myBio,
        colorIndex: myColor,
        avatarStyle: myAvatarStyle,
        avatarData: myAvatarData,
      });
      notify('Profile updated.', 'sage');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleHouseholdIconUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setHhIconLoading(true);
    try {
      const compressed = await shrinkProofImage(file);
      if (!compressed) {
        notify('Could not process that image. Please try a smaller JPG or PNG.', 'error');
        return;
      }
      setHhIconData(compressed);
      setHhIconType('custom');
    } finally {
      setHhIconLoading(false);
    }
  }

  async function handleSaveHouseholdIdentity(e: FormEvent) {
    e.preventDefault();
    setSavingIdentity(true);
    try {
      await updateHouseholdIdentity(household, currentMember, {
        name: hhName,
        iconType: hhIconType,
        iconPreset: hhIconPreset,
        iconData: hhIconData,
      });
      notify('Household name and icon updated.', 'sage');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setSavingIdentity(false);
    }
  }

  async function handleCopyInvite() {
    if (!adminInviteCode) {
      notify('Rotate the invite code to generate a new private code.', 'error');
      return;
    }
    try {
      await navigator.clipboard.writeText(adminInviteCode);
      notify('Invite code copied.', 'gold');
    } catch {
      notify(`Invite code: ${adminInviteCode}`, 'gold');
    }
  }

  async function handleRotateInvite() {
    setRotating(true);
    try {
      const code = await rotateInviteCode(household, currentMember);
      setAdminInviteCode(code);
      notify(`New private invite code created: ${code}`, 'sage');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setRotating(false);
    }
  }

  async function handleToggleRole(m: HouseholdMember) {
    const next = m.role === 'admin' ? 'member' : 'admin';
    try {
      await updateMemberRole(household, currentMember, m.uid, next);
      notify(`${m.displayName} is now ${next}.`, 'sage');
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    }
  }

  async function handleRemoveMember(m: HouseholdMember) {
    try {
      await removeHouseholdMember(household, currentMember, m.uid);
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
    setTRewardMode('fixed');
    setTQrk('50');
    setTRateCurrency('nzd');
    setTRateAmount('3.00');
    setTRateUnit('km');
    setTMaxQty('');
    setTLimit('day');
    setTCat('Fitness');
    setTProof('');
  }

  async function handleSaveTask(e: FormEvent) {
    e.preventDefault();
    setSavingTask(true);
    try {
      await saveTask(household.id, currentMember, {
        id: editTaskId,
        name: tName,
        qrk: Number(tQrk),
        limit: tLimit,
        proof: tProof,
        category: tCat,
        active: true,
        rewardMode: tRewardMode,
        rateCurrency: tRateCurrency,
        rateAmount: Number(tRateAmount),
        rateUnit: tRateUnit,
        maxQty: tMaxQty.trim() ? Number(tMaxQty) : 0,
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
      await saveReward(household.id, currentMember, {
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

        <div className="flex items-center gap-1 p-1 bg-panel border border-line rounded-lg max-w-full overflow-x-auto">
          {([
            ['household', 'Household'],
            ['profile', 'Profile'],
            ['appearance', 'Theme & Font'],
            ['members', 'Members'],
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
          {isAdmin && (
            <>
              <span className="hidden sm:inline-block w-px h-5 bg-line mx-1" aria-hidden="true" />
              {([
                canManageRules ? (['rules', 'Rules'] as const) : null,
                canManageTasks ? (['tasks', 'Tasks'] as const) : null,
                canManageRewards ? (['rewards', 'Catalog'] as const) : null,
              ].filter(Boolean) as Array<[SettingsTab, string]>).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setTab(val)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    tab === val
                      ? 'bg-gold text-obsidian'
                      : 'text-gold/85 hover:text-gold-bright'
                  }`}
                >
                  {label}
                </button>
              ))}
            </>
          )}
        </div>
      </div>

      {/* HOUSEHOLD IDENTITY (NAME & ICON) */}
      {tab === 'household' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 border border-line bg-panel rounded-xl p-6 space-y-6">
            <div className="flex items-center gap-4 pb-5 border-b border-line">
              <HouseholdIcon
                household={{
                  name: hhName || household.name,
                  iconType: hhIconType,
                  iconPreset: hhIconPreset,
                  iconData: hhIconData,
                }}
                size={64}
              />
              <div className="min-w-0">
                <h2 className="font-serif text-3xl text-gold-bright truncate">
                  {hhName || household.name}
                </h2>
                <p className="text-xs text-stone-dim mt-0.5">
                  {canRenameIcon
                    ? 'Rename your household or change the icon shown to all members.'
                    : 'Only household Admins can rename the household or change its icon.'}
                </p>
              </div>
            </div>

            {canRenameIcon ? (
              <form onSubmit={handleSaveHouseholdIdentity} className="space-y-5">
                <div>
                  <label htmlFor="hhRename" className="block text-xs text-stone mb-1.5">
                    Household name
                  </label>
                  <input
                    id="hhRename"
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.HOUSEHOLD_NAME_MAX}
                    value={hhName}
                    onChange={(e) => setHhName(e.target.value)}
                    placeholder="e.g. Home Treasury"
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory"
                  />
                </div>

                <div className="space-y-3">
                  <p className="text-xs text-stone">Household icon</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setHhIconType('default')}
                      className={`px-3 py-1.5 text-xs rounded-lg border cursor-pointer transition-colors ${
                        hhIconType === 'default'
                          ? 'border-gold bg-gold/12 text-gold-bright'
                          : 'border-line text-stone hover:text-ivory'
                      }`}
                    >
                      Default logo
                    </button>
                    <button
                      type="button"
                      onClick={() => setHhIconType('preset')}
                      className={`px-3 py-1.5 text-xs rounded-lg border cursor-pointer transition-colors ${
                        hhIconType === 'preset'
                          ? 'border-gold bg-gold/12 text-gold-bright'
                          : 'border-line text-stone hover:text-ivory'
                      }`}
                    >
                      Choose icon
                    </button>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-line-strong text-ivory hover:bg-panel-hover cursor-pointer transition-colors">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>{hhIconLoading ? 'Uploading…' : 'Upload photo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleHouseholdIconUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {hhIconType === 'preset' && (
                    <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 pt-1">
                      {HOUSEHOLD_ICON_PRESETS.map(({ id, label, Icon }) => {
                        const active = hhIconPreset === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              setHhIconPreset(id);
                              setHhIconType('preset');
                            }}
                            title={label}
                            aria-label={label}
                            className={`h-11 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                              active
                                ? 'border-gold bg-gold/14 text-gold-bright'
                                : 'border-line bg-obsidian text-stone hover:text-ivory hover:bg-panel-hover'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-line">
                  <button
                    type="submit"
                    disabled={savingIdentity}
                    className="px-5 py-2.5 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {savingIdentity ? 'Saving…' : 'Save household'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="text-sm text-stone space-y-2">
                <p>
                  You are a <span className="text-ivory font-medium">Member</span> of{' '}
                  <span className="text-gold-bright font-medium">{household.name}</span>.
                </p>
                <p className="text-xs text-stone-dim">
                  Ask a household Admin if you would like to rename the household or update its
                  custom icon.
                </p>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="border border-line bg-panel rounded-xl p-6 space-y-4">
              <h2 className="font-serif text-2xl text-gold-bright">
                {canManageInvites ? 'Invite code' : 'Access & invitations'}
              </h2>
              {canManageInvites ? (
                <>
                  <p className="text-sm text-stone">
                    Share this code so family or housemates can join{' '}
                    <span className="text-ivory">{household.name}</span> as Members.
                  </p>
                  <div className="flex items-center justify-between gap-3 bg-obsidian border border-line-strong rounded-lg px-4 py-3">
                    <span className="font-mono text-lg sm:text-xl tracking-[0.2em] text-gold-bright truncate">
                      {inviteLoading
                        ? '••••••••'
                        : adminInviteCode || 'Rotate to generate'}
                    </span>
                    <button
                      type="button"
                      disabled={!adminInviteCode}
                      onClick={handleCopyInvite}
                      className="inline-flex items-center gap-1.5 text-xs text-gold hover:text-gold-bright cursor-pointer whitespace-nowrap disabled:opacity-40"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleRotateInvite}
                    disabled={rotating}
                    className="inline-flex items-center gap-2 text-xs text-stone hover:text-gold-bright cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{rotating ? 'Rotating…' : 'Rotate invite code'}</span>
                  </button>
                </>
              ) : (
                <div className="space-y-3 text-sm text-stone">
                  <p>
                    Your role is <span className="text-ivory font-medium">{ROLE_LABELS[currentMember.role]}</span>.
                    Invitations and invite-code rotation are restricted to household Admins.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('members')}
                    className="text-xs text-gold hover:text-gold-bright underline underline-offset-4 cursor-pointer"
                  >
                    View role permissions
                  </button>
                </div>
              )}
            </div>

            <PWAInstallButton variant="card" />
          </div>
        </div>
      )}

      {/* PROFILE CUSTOMISATION */}
      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-7 border border-line bg-panel rounded-xl p-6 space-y-5"
          >
            <h2 className="font-serif text-2xl text-gold-bright">Customise your profile</h2>

            <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-line">
              <MemberAvatar
                member={{
                  displayName: myName || currentMember.displayName,
                  photoURL: currentMember.photoURL,
                  colorIndex: myColor,
                  avatarData: myAvatarData,
                  avatarStyle: myAvatarStyle,
                }}
                size={68}
              />
              <div className="space-y-2 flex-1 min-w-[200px]">
                <p className="text-xs text-stone">Avatar style</p>
                <div className="flex flex-wrap items-center gap-2">
                  {currentMember.photoURL && (
                    <button
                      type="button"
                      onClick={() => setMyAvatarStyle('photo')}
                      className={`px-3 py-1.5 text-xs rounded-lg border cursor-pointer transition-colors ${
                        myAvatarStyle === 'photo'
                          ? 'border-gold bg-gold/12 text-gold-bright'
                          : 'border-line text-stone hover:text-ivory'
                      }`}
                    >
                      Google photo
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setMyAvatarStyle('initials')}
                    className={`px-3 py-1.5 text-xs rounded-lg border cursor-pointer transition-colors ${
                      myAvatarStyle === 'initials'
                        ? 'border-gold bg-gold/12 text-gold-bright'
                        : 'border-line text-stone hover:text-ivory'
                    }`}
                  >
                    Monogram
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border border-line-strong text-ivory hover:bg-panel-hover cursor-pointer transition-colors">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{avatarLoading ? 'Uploading…' : 'Upload photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="sr-only"
                    />
                  </label>
                </div>
              </div>
            </div>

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
                className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory"
              />
            </div>

            <div>
              <label htmlFor="myBio" className="block text-xs text-stone mb-1.5">
                Short bio or focus motto
              </label>
              <input
                id="myBio"
                type="text"
                maxLength={SCHEMA_LIMITS.BIO_MAX}
                value={myBio}
                onChange={(e) => setMyBio(e.target.value)}
                placeholder="e.g. Consistency over intensity"
                className="w-full bg-obsidian border border-line-strong rounded-lg px-3.5 py-2.5 text-sm text-ivory placeholder:text-stone-dim"
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs text-stone">
                Accent colour ·{' '}
                <span className="text-gold-bright">
                  {MEMBER_COLORS[myColor % MEMBER_COLORS.length].name}
                </span>
              </p>
              <div className="flex flex-wrap items-center gap-2.5">
                {MEMBER_COLORS.map((c, idx) => (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setMyColor(idx)}
                    aria-label={c.name}
                    title={c.name}
                    className={`w-8 h-8 rounded-full border-2 flex items-center justify-center cursor-pointer transition-transform ${
                      myColor === idx ? 'scale-110 border-ivory' : 'border-transparent hover:scale-105'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  >
                    {myColor === idx && <Check className="w-4 h-4 text-white drop-shadow" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2.5 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer disabled:opacity-50"
              >
                {savingProfile ? 'Saving…' : 'Save profile'}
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

          <div className="lg:col-span-5 border border-line bg-panel rounded-xl p-6 space-y-4">
            <p className="text-xs text-stone-dim uppercase tracking-wider">Member preview</p>
            <div className="flex items-center gap-4">
              <MemberAvatar
                member={{
                  displayName: myName || currentMember.displayName,
                  photoURL: currentMember.photoURL,
                  colorIndex: myColor,
                  avatarData: myAvatarData,
                  avatarStyle: myAvatarStyle,
                }}
                size={56}
              />
              <div className="min-w-0">
                <p className="font-serif text-2xl text-gold-bright truncate">
                  {myName || currentMember.displayName}
                </p>
                <p className="text-xs text-stone capitalize">
                  {currentMember.role} · {household.name}
                </p>
              </div>
            </div>
            {myBio && (
              <p className="text-sm text-stone italic border-t border-line pt-3">“{myBio}”</p>
            )}
            <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
              <span className="text-xs text-stone-dim font-mono truncate">
                {showEmail ? user.email : maskEmail(user.email)}
              </span>
              <button
                type="button"
                onClick={() => setShowEmail((v) => !v)}
                className="inline-flex items-center gap-1 text-xs text-gold hover:text-gold-bright cursor-pointer shrink-0"
              >
                {showEmail ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showEmail ? 'Hide' : 'Show'}</span>
              </button>
            </div>

            <div className="border-t border-line pt-4 space-y-2">
              <p className="text-xs font-medium text-gold flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Privacy &amp; Encryption</span>
              </p>
              <ul className="space-y-1.5 text-xs text-stone leading-relaxed">
                <li>Your email address is locked to your account and never shared with other members.</li>
                <li>Household data travels over TLS 1.3 and is encrypted at rest with AES-256.</li>
                <li>Invite codes are cryptographically random and stored in an Admin-only vault.</li>
                <li>Admins can export AES-256-GCM encrypted ledger backups from the Ledger tab.</li>
              </ul>
            </div>

            <div className="border-t border-line pt-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-ivory">Font style</p>
                <p className="text-[11px] text-stone-dim truncate">
                  {findFontOption('display', fontPref.display).name} ·{' '}
                  {findFontOption('body', fontPref.body).name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('appearance')}
                className="text-xs text-gold hover:text-gold-bright underline underline-offset-4 cursor-pointer whitespace-nowrap shrink-0"
              >
                Change font
              </button>
            </div>

            <AppLockSettingsCard
              uid={user.uid}
              displayName={myName || currentMember.displayName}
              onLockNow={onLockNow}
              onLockConfigChanged={onLockConfigChanged}
              notify={notify}
            />
          </div>
        </div>
      )}

      {/* APPLICATION THEME & FONT */}
      {tab === 'appearance' && (
        <div className="space-y-10">
          <ThemeStudio
            theme={theme}
            customThemes={customThemes}
            onThemeChange={onThemeChange}
            onCustomThemesChange={onCustomThemesChange}
            notify={notify}
          />
          <FontStudio
            fontPref={fontPref}
            onFontChange={onFontChange}
            notify={notify}
          />
        </div>
      )}

      {/* MEMBERS & RBAC */}
      {tab === 'members' && (
        <div className="space-y-8">
          {canManageInvites && (
            <div className="border border-line bg-panel rounded-xl p-6 space-y-4 max-w-xl">
              <h2 className="font-serif text-2xl text-gold-bright">Invite code</h2>
              <p className="text-sm text-stone">
                Share this code so family or housemates can sign in with Google and join as Members.
              </p>
              <div className="flex items-center justify-between gap-3 bg-obsidian border border-line-strong rounded-lg px-4 py-3">
                <span className="font-mono text-lg sm:text-xl tracking-[0.2em] text-gold-bright truncate">
                  {inviteLoading
                    ? '••••••••'
                    : adminInviteCode || 'Rotate to generate'}
                </span>
                <button
                  type="button"
                  disabled={!adminInviteCode}
                  onClick={handleCopyInvite}
                  className="inline-flex items-center gap-1.5 text-xs text-gold hover:text-gold-bright cursor-pointer whitespace-nowrap disabled:opacity-40"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </button>
              </div>
              <button
                type="button"
                onClick={handleRotateInvite}
                disabled={rotating}
                className="inline-flex items-center gap-2 text-xs text-stone hover:text-gold-bright cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{rotating ? 'Rotating…' : 'Rotate invite code'}</span>
              </button>
            </div>
          )}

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
                  const canManage = canManageMember(currentMember, m, household.ownerId);
                  return (
                    <tr
                      key={m.uid}
                      className="border-b border-line/60 last:border-b-0 hover:bg-panel-elevated/40"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <MemberAvatar member={m} size={32} />
                          <div className="min-w-0">
                            <p className="text-ivory font-medium">
                              {m.displayName}
                              {m.uid === currentMember.uid && (
                                <span className="text-xs text-stone-dim ml-2">(you)</span>
                              )}
                              {isOwner && (
                                <span className="text-xs text-gold ml-2">· Owner</span>
                              )}
                            </p>
                            {m.bio && (
                              <p className="text-xs text-stone-dim truncate max-w-[260px]">
                                {m.bio}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className={`py-3 px-4 text-xs ${m.role === 'admin' ? 'text-gold font-medium' : 'text-stone'}`}>
                        {ROLE_LABELS[m.role]}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {canManage ? (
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
                          <span className="text-xs text-stone-dim">
                            {isOwner ? 'Protected owner' : '—'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          <section className="space-y-3">
            <div>
              <h2 className="font-serif text-2xl text-gold-bright">Role permissions</h2>
              <p className="text-sm text-stone mt-0.5">
                Access controls enforced across both the interface and database security rules.
              </p>
            </div>
            <div className="border border-line bg-panel rounded-xl overflow-x-auto">
              <table className="w-full min-w-[540px] text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-line text-xs text-stone">
                    <th className="py-3 px-4 font-medium">Permission</th>
                    <th className="py-3 px-4 font-medium">Area</th>
                    <th className="py-3 px-4 font-medium text-center">Admin</th>
                    <th className="py-3 px-4 font-medium text-center">Member</th>
                  </tr>
                </thead>
                <tbody>
                  {PERMISSION_MATRIX.map((entry) => (
                    <tr
                      key={entry.permission}
                      className="border-b border-line/60 last:border-b-0"
                    >
                      <td className="py-2.5 px-4">
                        <p className="text-ivory text-xs sm:text-sm">{entry.label}</p>
                        {entry.note && (
                          <p className="text-[11px] text-stone-dim mt-0.5">{entry.note}</p>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-stone-dim whitespace-nowrap">
                        {entry.category}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        {entry.admin ? (
                          <Check className="w-4 h-4 text-sage mx-auto" aria-label="Allowed for Admin" />
                        ) : (
                          <span className="text-xs text-stone-dim" aria-label="Not allowed">—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        {entry.member ? (
                          <Check className="w-4 h-4 text-sage mx-auto" aria-label="Allowed for Member" />
                        ) : (
                          <span className="text-xs text-stone-dim" aria-label="Not allowed">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* RULES */}
      {tab === 'rules' && canManageRules && (
        <form
          onSubmit={handleSaveRules}
          className="max-w-2xl border border-line bg-panel rounded-xl p-6 space-y-5"
        >
          <h2 className="font-serif text-2xl text-gold-bright">Economy rules</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <DualCurrencyInput
              id="rTarget"
              label="Cycle target"
              canonicalUnit="qrk"
              min={100}
              max={10000000}
              step={1}
              required
              value={targetQrk}
              onChange={setTargetQrk}
            />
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
      {tab === 'tasks' && canManageTasks && (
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
                placeholder={tRewardMode === 'rate' ? 'e.g. Outdoor walking' : 'e.g. Read 20 pages'}
                className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm text-ivory placeholder:text-stone-dim"
              />
            </div>

            <div>
              <span className="block text-xs text-stone mb-1.5">Reward calculation</span>
              <div
                className="grid grid-cols-2 gap-1 p-1 bg-obsidian border border-line rounded-lg"
                role="group"
                aria-label="Task reward calculation mode"
              >
                {([
                  ['fixed', 'Fixed amount'],
                  ['rate', 'Rate-based'],
                ] as const).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setTRewardMode(val)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      tRewardMode === val
                        ? 'bg-gold text-obsidian font-semibold'
                        : 'text-stone hover:text-ivory'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {tRewardMode === 'fixed' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                <DualCurrencyInput
                  id="tQrk"
                  label="Task reward"
                  canonicalUnit="qrk"
                  min={0.01}
                  max={1000000}
                  step={1}
                  required
                  compact
                  value={tQrk}
                  onChange={setTQrk}
                />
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
            ) : (
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  <div>
                    <span className="block text-xs text-stone mb-1">Rate currency</span>
                    <div
                      className="grid grid-cols-2 gap-1 p-1 bg-obsidian border border-line rounded-lg"
                      role="group"
                      aria-label="Rate currency"
                    >
                      {([
                        ['nzd', 'NZD ($)'],
                        ['qrk', 'QRK'],
                      ] as const).map(([curr, label]) => (
                        <button
                          key={curr}
                          type="button"
                          onClick={() => setTRateCurrency(curr)}
                          className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            tRateCurrency === curr
                              ? 'bg-gold text-obsidian font-semibold'
                              : 'text-stone hover:text-ivory'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="tRateAmount" className="block text-xs text-stone mb-1">
                      Rate per unit ({tRateCurrency === 'nzd' ? 'NZD' : 'QRK'})
                    </label>
                    <input
                      id="tRateAmount"
                      type="number"
                      min={0.01}
                      max={1000000}
                      step="any"
                      required
                      value={tRateAmount}
                      onChange={(e) => setTRateAmount(e.target.value)}
                      placeholder={tRateCurrency === 'nzd' ? '3.00' : '10'}
                      className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-ivory"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="tRateUnit" className="block text-xs text-stone mb-1">
                      Unit label
                    </label>
                    <input
                      id="tRateUnit"
                      type="text"
                      required
                      maxLength={SCHEMA_LIMITS.TASK_RATE_UNIT_MAX}
                      value={tRateUnit}
                      onChange={(e) => setTRateUnit(e.target.value)}
                      placeholder="km, gym session, hour"
                      className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm text-ivory placeholder:text-stone-dim"
                    />
                  </div>
                  <div>
                    <label htmlFor="tMaxQty" className="block text-xs text-stone mb-1">
                      Max per claim (optional)
                    </label>
                    <input
                      id="tMaxQty"
                      type="number"
                      min={0}
                      max={SCHEMA_LIMITS.TASK_QTY_MAX}
                      step="any"
                      value={tMaxQty}
                      onChange={(e) => setTMaxQty(e.target.value)}
                      placeholder="No cap"
                      className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-ivory placeholder:text-stone-dim"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="tLimitRate" className="block text-xs text-stone mb-1">Frequency</label>
                  <select
                    id="tLimitRate"
                    value={tLimit}
                    onChange={(e) => setTLimit(e.target.value as TaskLimit)}
                    className="w-full bg-obsidian border border-line-strong rounded-lg px-3 py-2 text-sm text-ivory"
                  >
                    <option value="day">Once a day</option>
                    <option value="any">Each time</option>
                  </select>
                </div>

                {Number(tRateAmount) > 0 && tRateUnit.trim() && (
                  <p className="text-xs text-stone border-t border-line/70 pt-2 font-mono tabular-nums">
                    Preview:{' '}
                    <span className="text-gold-bright">
                      {tRateCurrency === 'nzd'
                        ? formatNzd(Math.round(Number(tRateAmount) * 100))
                        : formatQrk(Math.round(Number(tRateAmount) * PLK_PER_QRK))}{' '}
                      / {tRateUnit.trim()}
                    </span>
                    {Number(tMaxQty) > 0
                      ? ` · Max ${formatQty(Number(tMaxQty))} ${tRateUnit.trim()} per claim`
                      : ' · No cap per claim'}
                  </p>
                )}
              </div>
            )}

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
                {tasks.map((t) => {
                  const rateBased = isRateTask(t);
                  return (
                    <tr key={t.id} className="border-b border-line/60 last:border-b-0">
                      <td className="py-3 px-4">
                        <p className="text-ivory font-medium">{t.name}</p>
                        <p className="text-xs text-stone-dim">
                          {t.category} · {t.limit === 'day' ? 'Daily' : 'Each time'}
                          {rateBased && t.maxQty && t.maxQty > 0
                            ? ` · Max ${formatQty(t.maxQty)} ${t.rateUnit}`
                            : ''}
                          {' · '}
                          {t.proof}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-gold-bright tabular-nums whitespace-nowrap">
                        {rateBased ? formatTaskRate(t) : <CurrencyValue plk={t.amt} />}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setEditTaskId(t.id);
                              setTName(t.name);
                              if (isRateTask(t) && t.rateCurrency && t.rateValue) {
                                setTRewardMode('rate');
                                setTRateCurrency(t.rateCurrency);
                                setTRateAmount(String(t.rateValue / 100));
                                setTRateUnit(t.rateUnit || '');
                                setTMaxQty(t.maxQty && t.maxQty > 0 ? String(t.maxQty) : '');
                              } else {
                                setTRewardMode('fixed');
                                setTQrk(String(t.amt / PLK_PER_QRK));
                                setTRateCurrency('nzd');
                                setTRateAmount('3.00');
                                setTRateUnit('km');
                                setTMaxQty('');
                              }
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
                                await deleteTask(household.id, t.id, currentMember);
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
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* REWARDS */}
      {tab === 'rewards' && canManageRewards && (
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
              <DualCurrencyInput
                id="rwCost"
                label="Reward cost"
                canonicalUnit="qrk"
                min={0.01}
                max={1000000}
                step={1}
                required
                compact
                value={rCost}
                onChange={setRCost}
              />
              <DualCurrencyInput
                id="rwCash"
                label="Pool cost (optional)"
                canonicalUnit="nzd"
                min={0}
                step={0.01}
                compact
                value={rCash}
                onChange={setRCash}
              />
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
                        {r.cashBackedCents > 0 ? (
                          <>
                            {' · '}
                            <CurrencyValue cents={r.cashBackedCents} /> pool
                          </>
                        ) : (
                          ' · Perk'
                        )}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-gold-bright tabular-nums whitespace-nowrap">
                      <CurrencyValue plk={r.costPlk} />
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
                              await deleteReward(household.id, r.id, currentMember);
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
