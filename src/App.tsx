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
import { AppShell } from './components/AppShell';
import { AuthGate, Emblem } from './components/AuthGate';
import { DashboardView } from './components/DashboardView';
import { EarnView } from './components/EarnView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GuideView } from './components/GuideView';
import { LedgerView } from './components/LedgerView';
import { RedeemView } from './components/RedeemView';
import { SettingsView } from './components/SettingsView';
import { TreasuryView } from './components/TreasuryView';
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
import { ensureUserProfile } from './lib/householdService';
import type {
  AppView,
  Household,
  HouseholdMember,
  HouseholdReward,
  HouseholdTask,
  LedgerTransaction,
  UserProfile,
} from './types';

type ToastTone = 'gold' | 'error' | 'sage';

function AppContent() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [household, setHousehold] = useState<Household | null>(null);
  const [members, setMembers] = useState<HouseholdMember[]>([]);
  const [tasks, setTasks] = useState<HouseholdTask[]>([]);
  const [rewards, setRewards] = useState<HouseholdReward[]>([]);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [householdReady, setHouseholdReady] = useState(false);

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [toast, setToast] = useState<{ msg: string; tone: ToastTone } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const notify = useCallback((msg: string, tone: ToastTone = 'gold') => {
    setToast({ msg, tone });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 4200);
  }, []);

  useEffect(() => {
    testConnection();
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Auth state listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (!u) {
        setProfile(null);
        setHousehold(null);
        setMembers([]);
        setTasks([]);
        setRewards([]);
        setTransactions([]);
        setHouseholdReady(false);
        setProfileLoading(false);
        setAuthLoading(false);
        return;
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

  // Live user profile listener (tracks activeHouseholdId across devices/tabs)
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

  const activeHouseholdId = profile?.activeHouseholdId || '';

  // Household data listeners (bounded limits for quota hygiene)
  useEffect(() => {
    if (!user || !activeHouseholdId) {
      setHousehold(null);
      setMembers([]);
      setTasks([]);
      setRewards([]);
      setTransactions([]);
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
      doc(db, 'households', activeHouseholdId),
      (snap) => {
        if (cancelled) return;
        if (!snap.exists()) {
          // Wait for server confirmation before treating a missing doc as deleted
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
      query(collection(db, 'households', activeHouseholdId, 'members'), limit(50)),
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
      query(collection(db, 'households', activeHouseholdId, 'tasks'), limit(100)),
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
      query(collection(db, 'households', activeHouseholdId, 'rewards'), limit(100)),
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

    const unsubTx = onSnapshot(
      query(
        collection(db, 'households', activeHouseholdId, 'transactions'),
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
      unsubTasks();
      unsubRewards();
      unsubTx();
    };
  }, [user, activeHouseholdId, notify]);

  const currentMember = useMemo(
    () => (user ? members.find((m) => m.uid === user.uid) ?? null : null),
    [members, user]
  );

  // Guard admin-only route if role changes dynamically
  useEffect(() => {
    if (currentMember && currentMember.role !== 'admin' && activeView === 'treasury') {
      setActiveView('dashboard');
    }
  }, [currentMember, activeView]);

  const economy = useMemo(() => {
    if (!household) return null;
    return deriveEconomy(household, members, transactions);
  }, [household, members, transactions]);

  const pendingCount = useMemo(
    () => transactions.filter((t) => t.status === 'pending').length,
    [transactions]
  );

  async function handleSignIn() {
    await signInWithPopup(auth, googleProvider);
  }

  async function handleSignOut() {
    await signOut(auth);
    setActiveView('dashboard');
    notify('Signed out.', 'gold');
  }

  const handleHouseholdReady = useCallback(
    (hhId: string) => {
      setProfile((prev) =>
        prev
          ? { ...prev, activeHouseholdId: hhId }
          : user
          ? {
              uid: user.uid,
              displayName: user.displayName || user.email?.split('@')[0] || 'Member',
              email: user.email || '',
              photoURL: user.photoURL || '',
              activeHouseholdId: hhId,
            }
          : null
      );
      setActiveView('dashboard');
    },
    [user]
  );

  const handleLeftHousehold = useCallback(() => {
    setProfile((prev) => (prev ? { ...prev, activeHouseholdId: '' } : prev));
    setActiveView('dashboard');
  }, []);

  const toastEl = toast && (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2.5 rounded-lg border text-sm shadow-xl max-w-[92vw] ${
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

  // 1. Auth loading or unauthenticated or no active household
  if (authLoading || (user && profileLoading && !profile)) {
    return (
      <>
        <div className="min-h-screen bg-obsidian flex items-center justify-center p-6">
          <div className="flex flex-col items-center gap-4">
            <Emblem size={88} className="opacity-85" />
            <p className="text-sm text-stone">Loading household treasury…</p>
          </div>
        </div>
        {toastEl}
      </>
    );
  }

  if (!user || !activeHouseholdId) {
    return (
      <>
        <AuthGate
          user={user}
          authLoading={false}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onHouseholdReady={handleHouseholdReady}
          notify={notify}
        />
        {toastEl}
      </>
    );
  }

  // 2. Hydrating household snapshot
  if (!householdReady) {
    return (
      <>
        <div className="min-h-screen bg-obsidian flex items-center justify-center p-6">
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

  // 3. Household deleted or current user removed from members
  if (!household || !currentMember || !economy) {
    return (
      <>
        <AuthGate
          user={user}
          authLoading={false}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          onHouseholdReady={handleHouseholdReady}
          notify={notify}
        />
        {toastEl}
      </>
    );
  }

  return (
    <>
      <AppShell
        household={household}
        currentMember={currentMember}
        activeView={activeView}
        pendingCount={pendingCount}
        onNavigate={setActiveView}
        onSignOut={handleSignOut}
      >
        {activeView === 'dashboard' && (
          <DashboardView
            household={household}
            currentMember={currentMember}
            economy={economy}
            tasks={tasks}
            transactions={transactions}
            onNavigate={setActiveView}
            notify={notify}
          />
        )}
        {activeView === 'earn' && (
          <EarnView
            household={household}
            currentMember={currentMember}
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
            transactions={transactions}
            notify={notify}
          />
        )}
        {activeView === 'treasury' && (
          <TreasuryView
            household={household}
            currentMember={currentMember}
            economy={economy}
            notify={notify}
          />
        )}
        {activeView === 'settings' && (
          <SettingsView
            user={user}
            household={household}
            currentMember={currentMember}
            members={members}
            tasks={tasks}
            rewards={rewards}
            onLeftHousehold={handleLeftHousehold}
            notify={notify}
          />
        )}
        {activeView === 'guide' && <GuideView />}
      </AppShell>
      {toastEl}
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
