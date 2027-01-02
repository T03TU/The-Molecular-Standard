import { useState, type ReactNode } from 'react';
import {
  ArrowLeftRight,
  Bell,
  BookOpen,
  Gift,
  GraduationCap,
  Landmark,
  LayoutDashboard,
  ListChecks,
  Lock,
  LogOut,
  Menu,
  MoreHorizontal,
  Palette,
  ScrollText,
  Settings,
  Target,
  X,
} from 'lucide-react';
import type { AppView, Household, HouseholdMember } from '../types';
import {
  getAllThemeIds,
  type CustomThemeDefinition,
  type ThemeId,
} from '../lib/theme';
import { ROLE_LABELS, hasPermission } from '../lib/rbac';
import { HouseholdIcon } from './HouseholdIcon';
import { MemberAvatar } from './MemberAvatar';
import { PWAInstallButton } from './PWAInstallButton';
import { ReleaseNotesModal } from './ReleaseNotesModal';
import { useCurrency } from './CurrencyContext';
import { APP_VERSION_TAG } from '../lib/releases';

interface AppShellProps {
  household: Household;
  currentMember: HouseholdMember;
  activeView: AppView;
  pendingCount: number;
  pendingGoalsCount: number;
  unreadNotificationsCount?: number;
  notificationSlot?: ReactNode;
  theme: ThemeId;
  customThemes: CustomThemeDefinition[];
  onThemeChange: (next: ThemeId) => void;
  onStartTutorial: () => void;
  onOpenHouseholdSettings?: () => void;
  onOpenProfileSettings?: () => void;
  onSwitchHousehold: () => void;
  onLockApp?: () => void;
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
  notifications: 'Notifications',
  settings: 'Settings',
  guide: 'How It Works',
};

export function AppShell({
  household,
  currentMember,
  activeView,
  pendingCount,
  pendingGoalsCount,
  unreadNotificationsCount = 0,
  notificationSlot,
  theme,
  customThemes,
  onThemeChange,
  onStartTutorial,
  onOpenHouseholdSettings,
  onOpenProfileSettings,
  onSwitchHousehold,
  onLockApp,
  onNavigate,
  onSignOut,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [releaseNotesOpen, setReleaseNotesOpen] = useState(false);
  const { mode: currencyMode, setMode: setCurrencyMode } = useCurrency();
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
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'guide', label: 'How It Works', icon: BookOpen },
  ];

  const mobileTabs: Array<{
    id: AppView;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }> = [
    {
      id: 'dashboard',
      label: 'Home',
      icon: LayoutDashboard,
      badge: isAdmin ? pendingCount : 0,
    },
    {
      id: 'goals',
      label: 'Goals',
      icon: Target,
      badge: pendingGoalsCount,
    },
    { id: 'earn', label: 'Earn', icon: ListChecks },
    { id: 'redeem', label: 'Redeem', icon: Gift },
  ];

  const adminNav: Array<{
    id: AppView;
    label: string;
    icon: typeof LayoutDashboard;
  }> = [{ id: 'treasury', label: 'Treasury', icon: Landmark }];

  function cycleTheme() {
    const ids = getAllThemeIds(customThemes);
    const idx = ids.indexOf(theme);
    const next = ids[(idx + 1) % ids.length];
    onThemeChange(next);
  }

  function go(view: AppView) {
    onNavigate(view);
    setMobileOpen(false);
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-panel border-r border-line pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <div className="px-5 py-4 sm:py-5 border-b border-line flex items-center justify-between gap-3 shrink-0">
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
          className="lg:hidden p-2 -mr-1 text-stone hover:text-ivory cursor-pointer shrink-0"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto overscroll-contain" aria-label="Primary navigation">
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
                {item.id === 'notifications' && unreadNotificationsCount > 0 && (
                  <span className="font-mono text-xs tabular-nums text-gold" title="Unread notifications">
                    {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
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

      <div className="px-4 py-4 border-t border-line space-y-3 shrink-0">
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
              onSwitchHousehold();
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-stone hover:text-gold-bright hover:bg-panel-hover rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
            <span>Switch household</span>
          </button>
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
            {onLockApp && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onLockApp();
                }}
                className="flex items-center gap-1.5 px-2.5 py-2 text-xs text-stone hover:text-gold-bright hover:bg-panel-hover rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                title="Lock app"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Lock</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="flex items-center gap-1.5 px-2.5 py-2 text-xs text-stone hover:text-ivory hover:bg-panel-hover rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className={onLockApp ? 'sr-only' : ''}>Sign out</span>
            </button>
          </div>
          <div className="pt-2 mt-1 border-t border-line/60 flex items-center justify-between gap-2 px-1">
            <span className="text-[11px] text-stone-dim">Version</span>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                setReleaseNotesOpen(true);
              }}
              className="font-mono text-xs tabular-nums text-gold hover:text-gold-bright px-2 py-0.5 rounded-md border border-line hover:border-line-strong bg-obsidian/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="View release notes and changelog"
            >
              {APP_VERSION_TAG}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="h-[100dvh] w-full max-w-[100vw] overflow-hidden flex bg-obsidian text-ivory">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 h-full">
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
          <aside className="relative z-50 w-[272px] max-w-[82vw] h-full">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Region — locked inside phone viewport */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        <header className="shrink-0 z-30 min-h-[3.5rem] sm:h-16 pt-[env(safe-area-inset-top)] px-3.5 sm:px-8 border-b border-line bg-obsidian/95 backdrop-blur-sm flex items-center justify-between gap-3 sm:gap-6">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-1.5 text-stone hover:text-ivory cursor-pointer shrink-0"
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
              <span className="font-medium text-ivory truncate">{VIEW_LABELS[activeView]}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {notificationSlot}
            <div
              className="inline-flex items-center rounded-lg border border-line bg-panel p-0.5 shrink-0"
              role="group"
              aria-label="Preferred currency display and input"
              title="Switch default display & entry currency between QRK and NZD"
            >
              {(['qrk', 'nzd'] as const).map((unit) => (
                <button
                  key={unit}
                  type="button"
                  onClick={() => setCurrencyMode(unit)}
                  className={`px-2 py-1 text-[11px] font-mono uppercase rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    currencyMode === unit
                      ? 'bg-gold text-obsidian font-semibold'
                      : 'text-stone hover:text-ivory'
                  }`}
                >
                  {unit}
                </button>
              ))}
            </div>
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={() => go(activeView === 'earn' ? 'redeem' : 'earn')}
              className="px-3 sm:px-4 py-2 bg-gold text-obsidian text-xs sm:text-sm font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {activeView === 'earn' ? 'Redeem' : 'Claim task'}
            </button>
          </div>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-y-contain">
          <main className="w-full max-w-[1160px] mx-auto px-3.5 sm:px-8 py-5 sm:py-8">
            {children}
          </main>

          <footer className="w-full max-w-[1160px] mx-auto px-3.5 sm:px-8 py-5 border-t border-line flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-stone-dim pb-6 lg:pb-6">
            <span>The Molecular Standard · ℏ</span>
            <span className="text-center sm:text-right">
              Private household reward token; real money remains in your bank accounts.
            </span>
          </footer>
        </div>

        {/* Fixed Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile quick navigation"
          className="lg:hidden shrink-0 border-t border-line bg-panel/95 backdrop-blur-sm pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 h-14">
            {mobileTabs.map((item) => {
              const Icon = item.icon;
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => go(item.id)}
                  className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer transition-colors ${
                    active ? 'text-gold-bright' : 'text-stone-dim hover:text-ivory'
                  }`}
                >
                  <div className="relative">
                    <Icon className="w-5 h-5" />
                    {item.badge && item.badge > 0 ? (
                      <span className="absolute -top-1 -right-2 min-w-[14px] h-[14px] px-1 rounded-full bg-gold text-obsidian font-mono text-[9px] font-bold flex items-center justify-center leading-none tabular-nums">
                        {item.badge > 9 ? '9+' : item.badge}
                      </span>
                    ) : null}
                  </div>
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer transition-colors ${
                ['ledger', 'settings', 'guide', 'treasury', 'notifications'].includes(activeView)
                  ? 'text-gold-bright'
                  : 'text-stone-dim hover:text-ivory'
              }`}
            >
              <MoreHorizontal className="w-5 h-5" />
              <span>More</span>
            </button>
          </div>
        </nav>
      </div>

      <ReleaseNotesModal
        open={releaseNotesOpen}
        onClose={() => setReleaseNotesOpen(false)}
      />
    </div>
  );
}
