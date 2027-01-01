import { useState, type ReactNode } from 'react';
import {
  BookOpen,
  Gift,
  Landmark,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  ScrollText,
  Settings,
  X,
} from 'lucide-react';
import type { AppView, Household, HouseholdMember } from '../types';
import { Emblem } from './AuthGate';

interface AppShellProps {
  household: Household;
  currentMember: HouseholdMember;
  activeView: AppView;
  pendingCount: number;
  onNavigate: (view: AppView) => void;
  onSignOut: () => Promise<void>;
  children: ReactNode;
}

const VIEW_LABELS: Record<AppView, string> = {
  dashboard: 'Overview',
  earn: 'Earn',
  redeem: 'Redeem',
  ledger: 'Ledger',
  treasury: 'Treasury',
  settings: 'Settings',
  guide: 'How It Works',
};

export function AppShell({
  household,
  currentMember,
  activeView,
  pendingCount,
  onNavigate,
  onSignOut,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const isAdmin = currentMember.role === 'admin';

  const navItems: Array<{
    id: AppView;
    label: string;
    icon: typeof LayoutDashboard;
    adminOnly?: boolean;
  }> = [
    { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
    { id: 'earn', label: 'Earn', icon: ListChecks },
    { id: 'redeem', label: 'Redeem', icon: Gift },
    { id: 'ledger', label: 'Ledger', icon: ScrollText },
    { id: 'treasury', label: 'Treasury', icon: Landmark, adminOnly: true },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'guide', label: 'How It Works', icon: BookOpen },
  ];

  const visibleNav = navItems.filter((item) => !item.adminOnly || isAdmin);

  function go(view: AppView) {
    onNavigate(view);
    setMobileOpen(false);
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-panel border-r border-line">
      <div className="px-5 py-5 border-b border-line flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => go('dashboard')}
          className="flex items-center gap-3 text-left cursor-pointer min-w-0"
        >
          <Emblem size={32} className="shrink-0" />
          <div className="min-w-0">
            <p className="font-serif text-lg font-semibold text-gold-bright leading-tight truncate">
              Molecular Standard
            </p>
            <p className="text-xs text-stone-dim truncate">{household.name}</p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-stone hover:text-ivory cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary navigation">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => go(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-gold/12 text-gold-bright font-medium'
                  : 'text-stone hover:text-ivory hover:bg-panel-hover'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'dashboard' && pendingCount > 0 && (
                <span className="font-mono text-xs tabular-nums text-gold">
                  {pendingCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-4 py-4 border-t border-line space-y-3">
        <div className="flex items-center gap-3 min-w-0">
          {currentMember.photoURL ? (
            <img
              src={currentMember.photoURL}
              alt={currentMember.displayName}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full object-cover border border-line shrink-0"
            />
          ) : (
            <div className="w-8 h-8 rounded-full border border-line bg-panel-elevated flex items-center justify-center text-xs font-semibold text-gold-bright shrink-0">
              {currentMember.displayName.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-ivory truncate">{currentMember.displayName}</p>
            <p className="text-xs text-stone-dim capitalize">
              {currentMember.role}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center gap-2 px-3 py-2 text-xs text-stone hover:text-ivory hover:bg-panel-hover rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-obsidian text-ivory">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-[264px] max-w-[82vw] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 border-b border-line bg-obsidian/92 backdrop-blur-sm flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-stone hover:text-ivory cursor-pointer shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 whitespace-nowrap">
              <span className="hidden sm:inline text-stone-dim truncate max-w-[180px]">
                {household.name}
              </span>
              <span className="hidden sm:inline text-stone-dim" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-ivory">{VIEW_LABELS[activeView]}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => go(activeView === 'earn' ? 'redeem' : 'earn')}
            className="px-4 py-2 bg-gold text-obsidian text-xs sm:text-sm font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {activeView === 'earn' ? 'Redeem tokens' : 'Claim a task'}
          </button>
        </header>

        <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-8 py-8">
          {children}
        </main>

        <footer className="w-full max-w-[1160px] mx-auto px-4 sm:px-8 py-6 border-t border-line flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-stone-dim">
          <span>The Molecular Standard · ℏ</span>
          <span>Private household reward token; real money remains in your bank accounts.</span>
        </footer>
      </div>
    </div>
  );
}
