/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { X } from 'lucide-react';
import { AppLockScreen } from './components/AppLockScreen';
import { AppShell } from './components/AppShell';
import { AuthGate, Emblem } from './components/AuthGate';
import { CurrencyProvider } from './components/CurrencyContext';
import { DashboardView } from './components/DashboardView';
import { EarnView } from './components/EarnView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GoalsView } from './components/GoalsView';
import { GuideView } from './components/GuideView';
import { HouseholdPicker } from './components/HouseholdPicker';
import { LedgerView } from './components/LedgerView';
import { NotificationBell } from './components/NotificationBell';
import { NotificationsView } from './components/NotificationsView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { RedeemView } from './components/RedeemView';
import { SettingsView, type SettingsTab } from './components/SettingsView';
import { TreasuryView } from './components/TreasuryView';
import { TutorialOverlay } from './components/TutorialOverlay';
import {
  AUTO_LOCK_HIDDEN_MS,
  clearAppLock,
  getAppLockConfig,
  hasPromptedAppLock,
} from './lib/appLock';
import { deriveEconomy } from './lib/economy';
import {
  OperationType,
  auth,
  db,
  friendlyFirestoreMessage,
  googleProvider,
  handleFirestoreError,
  testConnection,
} from './lib/firebase';
import { ensureUserProfile, loadUserHouseholds } from './lib/householdService';
import {
  evaluateUserReminders,
  isNotificationVisibleForUser,
  mergeNotificationPreferences,
  resolveNotificationPriority,
  sendBrowserPush,
} from './lib/notificationService';
import { hasPermission } from './lib/rbac';
import {
  applyTheme,
  getCustomThemes,
  getStoredTheme,
  type CustomThemeDefinition,
  type ThemeId,
} from './lib/theme';
import {
  applyFontPreference,
  getStoredFontPreference,
  type FontPreference,
} from './lib/fonts';
import { hasCompletedTutorial, markTutorialCompleted } from './lib/tutorialSteps';
import type {
  AppNotification,
  AppView,
  Household,
  HouseholdGoal,
  HouseholdMember,
  HouseholdReward,
  HouseholdSummary,
  HouseholdTask,
  LedgerTransaction,
  NotificationPreferences,
  PoolResetProposal,
  UserProfile,
} from './types';

type ToastTone = 'gold' | 'error' | 'sage';
type AppLockState = 'none' | 'prompt-setup' | 'locked' | 'unlocked';

function AppContent() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  // Quick unlock (biometrics / custom PIN) state
  const [appLockState, setAppLockState] = useState<AppLockState>('none');
  const [lockConfigVersion, setLockConfigVersion] = useState(0);
  const hiddenAtRef = useRef<number | null>(null);

  // Multi-household state: empty string shows HouseholdPicker after sign-in / unlock
  const [selectedHouseholdId, setSelectedHouseholdId] = useState('');
  const [userHouseholds, setUserHouseholds] = useState<HouseholdSummary[]>([]);
  const [householdsLoading, setHouseholdsLoading] = useState(false);

  const [household, setHousehold] = useState<Household | null>(null);
  const [members, setMembers] = useState<HouseholdMember[]>([]);
  const [goals, setGoals] = useState<HouseholdGoal[]>([]);
  const [tasks, setTasks] = useState<HouseholdTask[]>([]);
  const [rewards, setRewards] = useState<HouseholdReward[]>([]);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [poolResets, setPoolResets] = useState<PoolResetProposal[]>([]);
  const [householdReady, setHouseholdReady] = useState(false);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(() =>
    mergeNotificationPreferences(null)
  );
  const [notifTab, setNotifTab] = useState<'history' | 'preferences'>('history');
  const [notifNavKey, setNotifNavKey] = useState(0);
  const notifPrefsRef = useRef<NotificationPreferences>(notifPrefs);
  const notifInitialLoadedRef = useRef(false);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const attemptedNotifIdsRef = useRef<Set<string>>(new Set());
  const notifListRef = useRef<AppNotification[]>([]);

  const [customThemes, setCustomThemes] = useState<CustomThemeDefinition[]>(() => getCustomThemes());
  const [theme, setTheme] = useState<ThemeId>(() => getStoredTheme());
  const [fontPref, setFontPref] = useState<FontPreference>(() => getStoredFontPreference());
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('household');
  const [settingsNavKey, setSettingsNavKey] = useState(0);
  const [toast, setToast] = useState<{ msg: string; tone: ToastTone } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const tutorialCheckedForUid = useRef<string>('');

  useEffect(() => {
    notifPrefsRef.current = notifPrefs;
  }, [notifPrefs]);

  useEffect(() => {
    notifListRef.current = notifications;
  }, [notifications]);

  const lockConfigured = useMemo(() => {
    void lockConfigVersion;
    return user ? Boolean(getAppLockConfig(user.uid)) : false;
  }, [user, lockConfigVersion]);

  const handleThemeChange = useCallback(
    (next: ThemeId, overrideList?: CustomThemeDefinition[]) => {
      setTheme(next);
      applyTheme(next, overrideList ?? customThemes);
    },
    [customThemes]
  );

  const handleCustomThemesChange = useCallback((nextList: CustomThemeDefinition[]) => {
    setCustomThemes(nextList);
  }, []);

  const handleFontChange = useCallback(
    (next: FontPreference) => {
      const applied = applyFontPreference(next, user?.uid);
      setFontPref(applied);
    },
    [user]
  );

  const handleCompleteTutorial = useCallback(() => {
    setTutorialOpen(false);
    if (user) {
      markTutorialCompleted(user.uid);
    }
  }, [user]);

  const notify = useCallback((msg: string, tone: ToastTone = 'gold', durationMs = 4200) => {
    setToast({ msg, tone });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, durationMs);
  }, []);

  useEffect(() => {
    testConnection();
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Auth state listener (persisted locally so phone users don't re-login via Google constantly)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (!u) {
        const fallbackFonts = applyFontPreference(getStoredFontPreference());
        setFontPref(fallbackFonts);
        setProfile(null);
        setSelectedHouseholdId('');
        setUserHouseholds([]);
        setAppLockState('none');
        setHousehold(null);
        setMembers([]);
        setGoals([]);
        setTasks([]);
        setRewards([]);
        setTransactions([]);
        setNotifications([]);
        setNotifPrefs(mergeNotificationPreferences(null));
        notifInitialLoadedRef.current = false;
        seenNotifIdsRef.current.clear();
        attemptedNotifIdsRef.current.clear();
        setHouseholdReady(false);
        setProfileLoading(false);
        setAuthLoading(false);
        return;
      }

      // Always land on HouseholdPicker after sign-in / unlock
      setFontPref(applyFontPreference(getStoredFontPreference(u.uid), u.uid));
      setSelectedHouseholdId('');
      if (getAppLockConfig(u.uid)) {
        setAppLockState('locked');
      } else if (!hasPromptedAppLock(u.uid)) {
        setAppLockState('prompt-setup');
      } else {
        setAppLockState('unlocked');
      }

      setProfileLoading(true);
      try {
        const ensured = await ensureUserProfile(u);
        setProfile(ensured);
      } catch (err) {
        notify(friendlyFirestoreMessage(err), 'error');
      } finally {
        setAuthLoading(false);
      }
    });
    return () => unsub();
  }, [notify]);

  // Auto-relock after being hidden in the background for >= 60s
  useEffect(() => {
    if (!user) return;
    function onVisibilityChange() {
      if (!user) return;
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
        return;
      }
      const hiddenAt = hiddenAtRef.current;
      hiddenAtRef.current = null;
      if (
        hiddenAt &&
        Date.now() - hiddenAt >= AUTO_LOCK_HIDDEN_MS &&
        getAppLockConfig(user.uid)
      ) {
        setAppLockState('locked');
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [user]);

  // Live user profile listener
  useEffect(() => {
    if (!user) return;
    const unsub = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists() && !snap.metadata.hasPendingWrites) {
          setProfile(snap.data() as UserProfile);
        }
        setProfileLoading(false);
      },
      (err) => {
        setProfileLoading(false);
        try {
          handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
        } catch (wrapped) {
          notify(friendlyFirestoreMessage(wrapped), 'error');
        }
      }
    );
    return () => unsub();
  }, [user, notify]);

  // Real-time user notification preferences & notification inbox listeners
  useEffect(() => {
    if (!user) return;
    notifInitialLoadedRef.current = false;
    seenNotifIdsRef.current.clear();
    attemptedNotifIdsRef.current.clear();

    const unsubPrefs = onSnapshot(
      doc(db, 'users', user.uid, 'settings', 'notifications'),
      (snap) => {
        if (snap.exists()) {
          setNotifPrefs(mergeNotificationPreferences(snap.data() as Partial<NotificationPreferences>));
        } else {
          setNotifPrefs(mergeNotificationPreferences(null));
        }
      },
      () => {
        // Keep defaults on transient error
      }
    );

    const unsubNotifs = onSnapshot(
      query(
        collection(db, 'users', user.uid, 'notifications'),
        orderBy('createdAt', 'desc'),
        limit(100)
      ),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as AppNotification);
        setNotifications(list);

        if (!notifInitialLoadedRef.current) {
          list.forEach((item) => seenNotifIdsRef.current.add(item.id));
          notifInitialLoadedRef.current = true;
          return;
        }

        const prefsNow = notifPrefsRef.current;
        for (const item of list) {
          if (seenNotifIdsRef.current.has(item.id)) continue;
          seenNotifIdsRef.current.add(item.id);
          if (item.isRead) continue;
          const eff = resolveNotificationPriority(item, prefsNow);
          if (eff === 'disabled') continue;
          if (prefsNow.channels.push) {
            sendBrowserPush(item);
          }
          if (prefsNow.channels.inApp && (eff === 'critical' || eff === 'high')) {
            notify(item.title, eff === 'critical' ? 'error' : 'gold', eff === 'critical' ? 9500 : 5200);
          }
        }
      },
      () => {
        // Keep existing state on transient listener error
      }
    );

    return () => {
      unsubPrefs();
      unsubNotifs();
    };
  }, [user, notify]);

  const refreshUserHouseholds = useCallback(async () => {
    if (!user) return;
    setHouseholdsLoading(true);
    try {
      const list = await loadUserHouseholds(user, profile?.activeHouseholdId);
      setUserHouseholds(list);
    } catch (err) {
      notify(friendlyFirestoreMessage(err), 'error');
    } finally {
      setHouseholdsLoading(false);
    }
  }, [user, profile?.activeHouseholdId, notify]);

  // Load the user's household list whenever unlocked and viewing the HouseholdPicker
  useEffect(() => {
    if (!user || profileLoading || appLockState !== 'unlocked' || selectedHouseholdId) return;
    void refreshUserHouseholds();
  }, [user, profileLoading, appLockState, selectedHouseholdId, refreshUserHouseholds]);

  // Household data listeners (bounded limits for quota hygiene)
  useEffect(() => {
    if (!user || !selectedHouseholdId || appLockState !== 'unlocked') {
      setHousehold(null);
      setMembers([]);
      setGoals([]);
      setTasks([]);
      setRewards([]);
      setTransactions([]);
      setPoolResets([]);
      setHouseholdReady(false);
      return;
    }

    let cancelled = false;
    setHouseholdReady(false);
    let hhLoaded = false;
    let membersLoaded = false;
    const markReady = () => {
      if (!cancelled && hhLoaded && membersLoaded) setHouseholdReady(true);
    };

    const unsubHousehold = onSnapshot(
      doc(db, 'households', selectedHouseholdId),
      (snap) => {
        if (cancelled) return;
        if (!snap.exists()) {
          if (snap.metadata.fromCache) return;
          setHousehold(null);
          hhLoaded = true;
          markReady();
          return;
        }
        setHousehold(snap.data() as Household);
        hhLoaded = true;
        markReady();
      },
      (err) => {
        if (cancelled) return;
        setHousehold(null);
        hhLoaded = true;
        markReady();
        notify(friendlyFirestoreMessage(err), 'error');
      }
    );

    const unsubMembers = onSnapshot(
      query(collection(db, 'households', selectedHouseholdId, 'members'), limit(50)),
      (snap) => {
        if (cancelled) return;
        if (snap.empty && snap.metadata.fromCache) return;
        const list = snap.docs
          .map((d) => d.data() as HouseholdMember)
          .sort((a, b) => a.displayName.localeCompare(b.displayName));
        setMembers(list);
        membersLoaded = true;
        markReady();
      },
      (err) => {
        if (cancelled) return;
        membersLoaded = true;
        markReady();
        notify(friendlyFirestoreMessage(err), 'error');
      }
    );

    const unsubTasks = onSnapshot(
      query(collection(db, 'households', selectedHouseholdId, 'tasks'), limit(100)),
      (snap) => {
        if (cancelled) return;
        const list = snap.docs
          .map((d) => d.data() as HouseholdTask)
          .sort((a, b) => a.amt - b.amt || a.name.localeCompare(b.name));
        setTasks(list);
      },
      (err) => {
        if (!cancelled) notify(friendlyFirestoreMessage(err), 'error');
      }
    );

    const unsubRewards = onSnapshot(
      query(collection(db, 'households', selectedHouseholdId, 'rewards'), limit(100)),
      (snap) => {
        if (cancelled) return;
        const list = snap.docs
          .map((d) => d.data() as HouseholdReward)
          .sort((a, b) => a.costPlk - b.costPlk || a.title.localeCompare(b.title));
        setRewards(list);
      },
      (err) => {
        if (!cancelled) notify(friendlyFirestoreMessage(err), 'error');
      }
    );

    const unsubGoals = onSnapshot(
      query(collection(db, 'households', selectedHouseholdId, 'goals'), limit(100)),
      (snap) => {
        if (cancelled) return;
        const list = snap.docs
          .map((d) => d.data() as HouseholdGoal)
          .sort((a, b) => {
            const rank: Record<HouseholdGoal['status'], number> = {
              proposed: 0,
              active: 1,
              declined: 2,
              completed: 3,
            };
            return rank[a.status] - rank[b.status] || a.title.localeCompare(b.title);
          });
        setGoals(list);
      },
      (err) => {
        if (!cancelled) notify(friendlyFirestoreMessage(err), 'error');
      }
    );

    const unsubTx = onSnapshot(
      query(
        collection(db, 'households', selectedHouseholdId, 'transactions'),
        orderBy('createdAt', 'desc'),
        limit(200)
      ),
      (snap) => {
        if (cancelled) return;
        const list = snap.docs.map((d) => d.data() as LedgerTransaction);
        setTransactions(list);
      },
      (err) => {
        if (!cancelled) notify(friendlyFirestoreMessage(err), 'error');
      }
    );

    return () => {
      cancelled = true;
      unsubHousehold();
      unsubMembers();
      unsubGoals();
      unsubTasks();
      unsubRewards();
      unsubTx();
    };
  }, [user, selectedHouseholdId, appLockState, notify]);

  const currentMember = useMemo(
    () => (user ? members.find((m) => m.uid === user.uid) ?? null : null),
    [members, user]
  );

  // Admin-only real-time listener for unanimous pool reset proposals
  const canViewPoolResets = hasPermission(currentMember, 'pool:reset_vote');
  useEffect(() => {
    if (!user || !selectedHouseholdId || appLockState !== 'unlocked' || !canViewPoolResets) {
      setPoolResets([]);
      return;
    }
    let cancelled = false;
    const unsubResets = onSnapshot(
      query(
        collection(db, 'households', selectedHouseholdId, 'poolResets'),
        orderBy('createdAt', 'desc'),
        limit(25)
      ),
      (snap) => {
        if (cancelled) return;
        setPoolResets(snap.docs.map((d) => d.data() as PoolResetProposal));
      },
      (err) => {
        if (!cancelled) notify(friendlyFirestoreMessage(err), 'error');
      }
    );
    return () => {
      cancelled = true;
      unsubResets();
    };
  }, [user, selectedHouseholdId, appLockState, canViewPoolResets, notify]);

  // Guard admin-only routes if role changes dynamically
  useEffect(() => {
    if (!currentMember) return;
    if (!hasPermission(currentMember, 'treasury:manage') && activeView === 'treasury') {
      setActiveView('dashboard');
    }
    if (
      !hasPermission(currentMember, 'household:manage_rules') &&
      (settingsTab === 'rules' || settingsTab === 'tasks' || settingsTab === 'rewards')
    ) {
      setSettingsTab('household');
    }
  }, [currentMember, activeView, settingsTab]);

  // Auto-launch guided tutorial once for first-time users entering a household
  useEffect(() => {
    if (!user || !householdReady || !household || !currentMember || appLockState !== 'unlocked') {
      return;
    }
    if (tutorialCheckedForUid.current === user.uid) return;
    tutorialCheckedForUid.current = user.uid;
    if (!hasCompletedTutorial(user.uid)) {
      setTutorialOpen(true);
    }
  }, [user, householdReady, household, currentMember, appLockState]);

  const economy = useMemo(() => {
    if (!household) return null;
    return deriveEconomy(household, members, transactions);
  }, [household, members, transactions]);

  // Idempotent evaluator for time-dependent reminders (goals, payday, FX thresholds)
  useEffect(() => {
    if (!user || !householdReady || !household || !currentMember || !economy || appLockState !== 'unlocked') {
      return;
    }
    const run = () => {
      const existingIds = new Set(notifListRef.current.map((n) => n.id));
      void evaluateUserReminders({
        uid: user.uid,
        household,
        currentMember,
        goals,
        transactions,
        economy,
        prefs: notifPrefs,
        existingIds,
        attemptedIds: attemptedNotifIdsRef.current,
      });
    };
    run();
    const timer = window.setInterval(run, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [user, householdReady, household, currentMember, goals, transactions, economy, notifPrefs, appLockState]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.isRead && isNotificationVisibleForUser(n, notifPrefs)).length,
    [notifications, notifPrefs]
  );

  const pendingCount = useMemo(
    () => transactions.filter((t) => t.status === 'pending').length,
    [transactions]
  );

  const pendingGoalsCount = useMemo(
    () =>
      user
        ? goals.filter(
            (g) =>
              g.status === 'proposed' &&
              g.requiredApprovers.includes(user.uid) &&
              !g.approvals.includes(user.uid)
          ).length
        : 0,
    [goals, user]
  );

  async function handleSignIn() {
    await signInWithPopup(auth, googleProvider);
  }

  async function handleSignOut() {
    await signOut(auth);
    setActiveView('dashboard');
    notify('Signed out.', 'gold');
  }

  async function handleSignOutResetLock() {
    if (user) {
      clearAppLock(user.uid);
    }
    await signOut(auth);
    setActiveView('dashboard');
    notify('Signed out. Sign in with Google to set a new PIN.', 'gold');
  }

  const handleSelectHousehold = useCallback((hhId: string) => {
    setSelectedHouseholdId(hhId);
    setActiveView('dashboard');
  }, []);

  const handleSwitchHousehold = useCallback(() => {
    setSelectedHouseholdId('');
    setActiveView('dashboard');
  }, []);

  const handleLeftHousehold = useCallback(() => {
    setSelectedHouseholdId('');
    setActiveView('dashboard');
  }, []);

  const handleLockApp = useCallback(() => {
    if (!user || !getAppLockConfig(user.uid)) return;
    setAppLockState('locked');
  }, [user]);

  const toastEl = toast && (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2.5 rounded-lg border text-sm shadow-xl max-w-[92vw] ${
        toast.tone === 'error'
          ? 'bg-[#211614] border-terracotta/50 text-terracotta'
          : toast.tone === 'sage'
          ? 'bg-[#141d16] border-sage/45 text-sage'
          : 'bg-panel-elevated border-gold/45 text-gold-bright'
      }`}
    >
      <span>{toast.msg}</span>
      <button
        type="button"
        onClick={() => setToast(null)}
        className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
        aria-label="Dismiss notification"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  // 1. Auth loading
  if (authLoading || (user && profileLoading && !profile)) {
    return (
      <>
        <div className="h-[100dvh] bg-obsidian flex items-center justify-center p-6">
          <div className="flex flex-col items-center gap-4">
            <Emblem size={88} className="opacity-85" />
            <p className="text-sm text-stone">Loading household treasury…</p>
          </div>
        </div>
        {toastEl}
      </>
    );
  }

  // 2. Unauthenticated Google sign-in screen
  if (!user) {
    return (
      <>
        <AuthGate
          user={null}
          authLoading={false}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onHouseholdReady={handleSelectHousehold}
          notify={notify}
        />
        {toastEl}
      </>
    );
  }

  // 3. First-time PIN setup or Biometric/PIN quick unlock screen
  if (appLockState === 'prompt-setup' || appLockState === 'locked') {
    const displayName =
      profile?.displayName || user.displayName || user.email?.split('@')[0] || 'Member';
    return (
      <>
        <AppLockScreen
          key={appLockState}
          uid={user.uid}
          displayName={displayName}
          mode={appLockState === 'prompt-setup' ? 'setup' : 'unlock'}
          onUnlocked={() => {
            setLockConfigVersion((v) => v + 1);
            setAppLockState('unlocked');
          }}
          onSkipSetup={() => {
            setLockConfigVersion((v) => v + 1);
            setAppLockState('unlocked');
          }}
          onSignOutReset={handleSignOutResetLock}
          notify={notify}
        />
        {toastEl}
      </>
    );
  }

  // 4. Multi-household landing picker (always shown on login/unlock and when switching households)
  if (!selectedHouseholdId) {
    return (
      <>
        <HouseholdPicker
          user={user}
          households={userHouseholds}
          loading={householdsLoading}
          lockConfigured={lockConfigured}
          onRefresh={refreshUserHouseholds}
          onSelectHousehold={handleSelectHousehold}
          onLockApp={handleLockApp}
          onSignOut={handleSignOut}
          notify={notify}
        />
        <OfflineIndicator />
        {toastEl}
      </>
    );
  }

  // 5. Hydrating selected household snapshot
  if (!householdReady) {
    return (
      <>
        <div className="h-[100dvh] bg-obsidian flex items-center justify-center p-6">
          <div className="w-full max-w-4xl space-y-6">
            <div className="h-8 w-56 rounded-lg bg-panel animate-pulse" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-28 rounded-xl bg-panel border border-line animate-pulse" />
              ))}
            </div>
            <div className="h-56 rounded-xl bg-panel border border-line animate-pulse" />
          </div>
        </div>
        {toastEl}
      </>
    );
  }

  // 6. Selected household deleted or user removed -> return to HouseholdPicker
  if (!household || !currentMember || !economy) {
    return (
      <>
        <HouseholdPicker
          user={user}
          households={userHouseholds}
          loading={householdsLoading}
          lockConfigured={lockConfigured}
          onRefresh={refreshUserHouseholds}
          onSelectHousehold={handleSelectHousehold}
          onLockApp={handleLockApp}
          onSignOut={handleSignOut}
          notify={notify}
        />
        {toastEl}
      </>
    );
  }

  return (
    <CurrencyProvider rateCentsPerPlk={economy.rateCentsPerPlk}>
      <AppShell
        household={household}
        currentMember={currentMember}
        activeView={activeView}
        pendingCount={pendingCount}
        pendingGoalsCount={pendingGoalsCount}
        unreadNotificationsCount={unreadNotificationsCount}
        notificationSlot={
          <NotificationBell
            uid={user.uid}
            household={household}
            currentMember={currentMember}
            members={members}
            economy={economy}
            goals={goals}
            transactions={transactions}
            notifications={notifications}
            prefs={notifPrefs}
            onOpenCentre={(nextTab) => {
              setNotifTab(nextTab);
              setNotifNavKey((k) => k + 1);
              setActiveView('notifications');
            }}
            onNavigate={setActiveView}
            notify={notify}
          />
        }
        theme={theme}
        customThemes={customThemes}
        onThemeChange={handleThemeChange}
        onStartTutorial={() => setTutorialOpen(true)}
        onOpenHouseholdSettings={() => {
          setSettingsTab('household');
          setSettingsNavKey((k) => k + 1);
          setActiveView('settings');
        }}
        onOpenProfileSettings={() => {
          setSettingsTab('profile');
          setSettingsNavKey((k) => k + 1);
          setActiveView('settings');
        }}
        onSwitchHousehold={handleSwitchHousehold}
        onLockApp={lockConfigured ? handleLockApp : undefined}
        onNavigate={setActiveView}
        onSignOut={handleSignOut}
      >
        {activeView === 'dashboard' && (
          <DashboardView
            household={household}
            currentMember={currentMember}
            members={members}
            economy={economy}
            goals={goals}
            tasks={tasks}
            transactions={transactions}
            poolResets={poolResets}
            onNavigate={setActiveView}
            notify={notify}
          />
        )}
        {activeView === 'goals' && (
          <GoalsView
            household={household}
            currentMember={currentMember}
            members={members}
            goals={goals}
            notify={notify}
          />
        )}
        {activeView === 'earn' && (
          <EarnView
            household={household}
            currentMember={currentMember}
            members={members}
            economy={economy}
            tasks={tasks}
            transactions={transactions}
            notify={notify}
          />
        )}
        {activeView === 'redeem' && (
          <RedeemView
            household={household}
            currentMember={currentMember}
            members={members}
            economy={economy}
            rewards={rewards}
            notify={notify}
          />
        )}
        {activeView === 'ledger' && (
          <LedgerView
            household={household}
            currentMember={currentMember}
            transactions={transactions}
            notify={notify}
          />
        )}
        {activeView === 'treasury' && (
          <TreasuryView
            household={household}
            currentMember={currentMember}
            members={members}
            economy={economy}
            transactions={transactions}
            poolResets={poolResets}
            notify={notify}
          />
        )}
        {activeView === 'notifications' && (
          <NotificationsView
            key={`${notifTab}-${notifNavKey}`}
            uid={user.uid}
            household={household}
            currentMember={currentMember}
            members={members}
            economy={economy}
            goals={goals}
            transactions={transactions}
            notifications={notifications}
            prefs={notifPrefs}
            initialTab={notifTab}
            onPrefsSaved={(next) => setNotifPrefs(next)}
            onNavigate={setActiveView}
            notify={notify}
          />
        )}
        {activeView === 'settings' && (
          <SettingsView
            key={`${settingsTab}-${settingsNavKey}`}
            user={user}
            household={household}
            currentMember={currentMember}
            members={members}
            tasks={tasks}
            rewards={rewards}
            theme={theme}
            customThemes={customThemes}
            fontPref={fontPref}
            initialTab={settingsTab}
            onThemeChange={handleThemeChange}
            onCustomThemesChange={handleCustomThemesChange}
            onFontChange={handleFontChange}
            onLeftHousehold={handleLeftHousehold}
            onLockNow={handleLockApp}
            onLockConfigChanged={() => setLockConfigVersion((v) => v + 1)}
            notify={notify}
          />
        )}
        {activeView === 'guide' && (
          <GuideView onStartTutorial={() => setTutorialOpen(true)} />
        )}
      </AppShell>
      <TutorialOverlay
        open={tutorialOpen}
        userRole={currentMember.role}
        onNavigateView={setActiveView}
        onComplete={handleCompleteTutorial}
      />
      <OfflineIndicator />
      {toastEl}
    </CurrencyProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
