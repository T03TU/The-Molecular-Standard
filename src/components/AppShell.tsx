import { useState, type ReactNode } from 'react';
import {
  BookOpen,
  Gift,
  GraduationCap,
  Landmark,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Palette,
  ScrollText,
  Settings,
  Target,
  X,
} from 'lucide-react';
import type { AppView, Household, HouseholdMember } from '../types';
import { THEME_OPTIONS, type ThemeId } from '../lib/theme';
import { ROLE_LABELS, hasPermission } from '../lib/rbac';
import { HouseholdIcon } from './HouseholdIcon';
import { MemberAvatar } from './MemberAvatar';
import { PWAInstallButton } from './PWAInstallButton';

interface AppShellProps {
  household: Household;
  currentMember: HouseholdMember;
  activeView: AppView;
  pendingCount: number;
  pendingGoalsCount: number;
  theme: ThemeId;
  onThemeChange: (next: ThemeId) => void;
  onStartTutorial: () => void;
  onOpenHouseholdSettings?: () => void;
  onOpenProfileSettings?: () => void;
  onNavigate: (view: AppView) => void;
  onSignOut: () => Promise<void>;
  children: ReactNode;
}

const VIEW_LABELS: Record<AppView, string> = {
  dashboard: 'Overview',
  goals: 'Goals',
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
  pendingGoalsCount,
  theme,
  onThemeChange,
  onStartTutorial,
  onOpenHouseholdSettings,
  onOpenProfileSettings,
  onNavigate,
  onSignOut,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const isAdmin = hasPermission(currentMember, 'treasury:manage');

  const workspaceNav: Array<{
    id: AppView;
    label: string;
    icon: typeof LayoutDashboard;
  }> = [
    { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
    { id: 'goals', label: 'Goals', icon: Target },
    { id: 'earn', label: 'Earn', icon: ListChecks },
    { id: 'redeem', label: 'Redeem', icon: Gift },
    { id: 'ledger', label: 'Ledger', icon: ScrollText },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'guide', label: 'How It Works', icon: BookOpen },
  ];

  const adminNav: Array<{
    id: AppView;
    label: string;
    icon: typeof LayoutDashboard;
  }> = [{ id: 'treasury', label: 'Treasury', icon: Landmark }];

  function cycleTheme() {
    const idx = THEME_OPTIONS.findIndex((t) => t.id === theme);
    const next = THEME_OPTIONS[(idx + 1) % THEME_OPTIONS.length];
    onThemeChange(next.id);
  }

  function go(view: AppView) {
    onNavigate(view);
    setMobileOpen(false);
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-panel border-r border-line">
      <div className="px-5 py-5 border-b border-line flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            if (onOpenHouseholdSettings) {
              onOpenHouseholdSettings();
              setMobileOpen(false);
            } else {
              go('dashboard');
            }
          }}
          title="Household name and icon settings"
          className="flex items-center gap-3 text-left cursor-pointer min-w-0 hover:opacity-90 transition-opacity"
        >
          <HouseholdIcon household={household} size={34} className="shrink-0" />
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

      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto" aria-label="Primary navigation">
        <div className="space-y-1">
          <p className="px-3 pb-1 text-[10px] font-medium tracking-[0.16em] uppercase text-stone-dim">
            Workspace
          </p>
          {workspaceNav.map((item) => {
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
                {item.id === 'dashboard' && isAdmin && pendingCount > 0 && (
                  <span className="font-mono text-xs tabular-nums text-gold" title="Awaiting Admin review">
                    {pendingCount}
                  </span>
                )}
                {item.id === 'goals' && pendingGoalsCount > 0 && (
                  <span className="font-mono text-xs tabular-nums text-gold" title="Awaiting your approval">
                    {pendingGoalsCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {isAdmin && (
          <div className="space-y-1 pt-3 border-t border-line/70">
            <p className="px-3 pb-1 text-[10px] font-medium tracking-[0.16em] uppercase text-gold/80">
              Admin Controls
            </p>
            {adminNav.map((item) => {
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
                </button>
              );
            })}
          </div>
        )}
      </nav>

      <div className="px-4 py-4 border-t border-line space-y-3">
        <button
          type="button"
          onClick={() => {
            if (onOpenProfileSettings) {
              onOpenProfileSettings();
              setMobileOpen(false);
            } else {
              go('settings');
            }
          }}
          title="Profile settings"
          className="w-full flex items-center gap-3 min-w-0 text-left hover:opacity-90 transition-opacity cursor-pointer"
        >
          <MemberAvatar member={currentMember} size={34} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-ivory truncate">{currentMember.displayName}</p>
            <p className={`text-xs truncate ${isAdmin ? 'text-gold' : 'text-stone-dim'}`}>
              {ROLE_LABELS[currentMember.role]}
              {currentMember.bio ? ` · ${currentMember.bio}` : ''}
            </p>
          </div>
        </button>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onStartTutorial();
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-stone hover:text-gold-bright hover:bg-panel-hover rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <GraduationCap className="w-3.5 h-3.5 shrink-0" />
            <span>Guided tutorial</span>
          </button>
          <PWAInstallButton variant="sidebar" onAfterClick={() => setMobileOpen(false)} />
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={cycleTheme}
              className="flex-1 flex items-center gap-2 px-3 py-2 text-xs text-stone hover:text-ivory hover:bg-panel-hover rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              title="Switch application theme"
            >
              <Palette className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Theme</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="flex-1 flex items-center gap-2 px-3 py-2 text-xs text-stone hover:text-ivory hover:bg-panel-hover rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Sign out</span>
            </button>
          </div>
        </div>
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

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={() => go(activeView === 'earn' ? 'redeem' : 'earn')}
              className="px-4 py-2 bg-gold text-obsidian text-xs sm:text-sm font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {activeView === 'earn' ? 'Redeem tokens' : 'Claim a task'}
            </button>
          </div>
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
