import React, { useState } from 'react';
import {
  LayoutDashboard,
  CalendarCheck,
  BookOpen,
  Award,
  Users,
  Layers,
  Settings,
  GraduationCap,
  Sun,
  Moon,
  WifiOff,
  Menu,
  X,
  ChevronDown,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { NavTab, Semester } from '../../types/models';

interface AppShellProps {
  semesters: Semester[];
  activeSemester: Semester | null;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
  { id: 'subjects', label: 'Subjects', icon: BookOpen },
  { id: 'marks', label: 'External Marks', icon: Award },
  { id: 'faculty', label: 'Faculty', icon: Users },
  { id: 'semesters', label: 'Semesters', icon: Layers },
  { id: 'settings', label: 'Settings & Backup', icon: Settings },
];

const MOBILE_PRIMARY_TABS: NavTab[] = ['dashboard', 'attendance', 'subjects', 'marks'];

export const AppShell: React.FC<AppShellProps> = ({
  semesters,
  activeSemester,
  children,
}) => {
  const {
    activeTab,
    navigateTo,
    activeSemesterId,
    setActiveSemesterId,
    settings,
    updateSettings,
    isOnline,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const toggleTheme = () => {
    const next = settings.theme === 'dark' ? 'light' : 'dark';
    updateSettings({ theme: next });
  };

  const handleNavClick = (tab: NavTab) => {
    navigateTo(tab, null);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-zinc-200 bg-white md:flex dark:border-zinc-800 dark:bg-zinc-900">
        {/* Brand */}
        <div className="flex h-14 items-center gap-2.5 border-b border-zinc-200 px-5 dark:border-zinc-800">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-600 text-white shadow-xs">
            <GraduationCap className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              mano's tracker
            </p>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Personal Tracker</p>
          </div>
        </div>

        {/* Semester Switcher */}
        <div className="border-b border-zinc-200 p-3 dark:border-zinc-800">
          <label className="mb-1 block px-1 text-[10px] font-semibold tracking-wider text-zinc-400 uppercase">
            Active Semester
          </label>
          {semesters.length > 0 ? (
            <div className="relative">
              <select
                value={activeSemesterId ?? ''}
                onChange={(e) => setActiveSemesterId(Number(e.target.value))}
                className="w-full appearance-none rounded-lg border border-zinc-200 bg-zinc-50 py-2 pr-8 pl-3 text-xs font-medium text-zinc-800 transition-colors focus:border-violet-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              >
                {semesters.map((sem) => (
                  <option key={sem.id} value={sem.id}>
                    {sem.name}
                    {sem.isCurrent ? ' (Current)' : ''}
                    {sem.isArchived ? ' (Archived)' : ''}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleNavClick('semesters')}
              className="w-full rounded-lg border border-dashed border-violet-300 bg-violet-50/70 px-3 py-2 text-left text-xs font-medium text-violet-700 transition-colors hover:bg-violet-100 dark:border-violet-800 dark:bg-violet-950/30 dark:text-violet-300"
            >
              + Create first semester
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-0.5 overflow-y-auto p-3" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] font-medium transition-colors ${
                  isActive
                    ? 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-violet-600 dark:text-violet-400' : 'text-zinc-400'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Footer Status & Theme */}
        <div className="border-t border-zinc-200 p-3 dark:border-zinc-800">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              {!isOnline ? (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-500" />
                  <span>Offline mode</span>
                </>
              ) : (
                <>
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span>Local &amp; synced</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg border border-zinc-200 p-1.5 text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-800 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
              aria-label="Toggle theme"
              title="Toggle light/dark theme"
            >
              {settings.theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-zinc-200 bg-white/95 px-3.5 backdrop-blur-md md:hidden dark:border-zinc-800 dark:bg-zinc-900/95">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-violet-600 text-white">
            <GraduationCap className="h-4 w-4" />
          </div>
          <span className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            mano's tracker
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {!isOnline && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
              <WifiOff className="h-3 w-3" />
              Offline
            </span>
          )}
          {semesters.length > 0 && (
            <select
              value={activeSemesterId ?? ''}
              onChange={(e) => setActiveSemesterId(Number(e.target.value))}
              className="max-w-[115px] truncate rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
              aria-label="Select semester"
            >
              {semesters.map((sem) => (
                <option key={sem.id} value={sem.id}>
                  {sem.name}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            className="rounded-lg p-2 text-zinc-500 active:bg-zinc-100 dark:text-zinc-400 dark:active:bg-zinc-800"
            aria-label="Toggle theme"
          >
            {settings.theme === 'dark' ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="rounded-lg p-2 text-zinc-600 active:bg-zinc-100 dark:text-zinc-300 dark:active:bg-zinc-800"
            aria-label="Open menu"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-zinc-950/40 backdrop-blur-[1px] md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="absolute top-14 right-0 left-0 space-y-3 border-b border-zinc-200 bg-white p-3.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="grid grid-cols-2 gap-2">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`flex min-h-[44px] items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300'
                        : 'bg-zinc-50 text-zinc-700 active:bg-zinc-100 dark:bg-zinc-800/60 dark:text-zinc-300 dark:active:bg-zinc-800'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between border-t border-zinc-100 pt-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              <span>Target: {settings.attendanceTarget}%</span>
              <span>{isOnline ? 'Online · SQLite Local' : 'Offline · SQLite Local'}</span>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-8 md:pl-64">
        <div className="mx-auto max-w-6xl px-3.5 py-4 sm:px-6 sm:py-6 lg:px-8">
          {activeSemester && activeTab !== 'semesters' && activeTab !== 'settings' && (
            <div className="mb-4 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span>
                Semester:{' '}
                <strong className="font-medium text-zinc-800 dark:text-zinc-200">
                  {activeSemester.name}
                </strong>
                {activeSemester.isArchived && (
                  <span className="ml-2 rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                    Archived
                  </span>
                )}
              </span>
              <span className="hidden sm:inline">Target: {settings.attendanceTarget}%</span>
            </div>
          )}
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        className="fixed right-0 bottom-0 left-0 z-20 flex items-center justify-around border-t border-zinc-200 bg-white/95 px-2 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] backdrop-blur-md md:hidden dark:border-zinc-800 dark:bg-zinc-900/95"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.filter((item) => MOBILE_PRIMARY_TABS.includes(item.id)).map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-medium transition-colors ${
                isActive
                  ? 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300'
                  : 'text-zinc-500 active:bg-zinc-100 dark:text-zinc-400 dark:active:bg-zinc-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label === 'External Marks' ? 'Marks' : item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className={`flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10px] font-medium transition-colors ${
            !MOBILE_PRIMARY_TABS.includes(activeTab)
              ? 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300'
              : 'text-zinc-500 active:bg-zinc-100 dark:text-zinc-400 dark:active:bg-zinc-800'
          }`}
        >
          <Layers className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
};
