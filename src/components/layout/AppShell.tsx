import React, { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  BookOpen,
  CalendarDays,
  BookMarked,
  ClipboardCheck,
  FileSpreadsheet,
  Wallet,
  CreditCard,
  CalendarRange,
  Printer,
  Settings,
  UserCircle,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  Globe,
  Search,
  Network,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { SchoolCrest } from '../ui/SchoolCrest';
import type { UserRole } from '../../types';
import type { TranslationKey } from '../../i18n/translations';

export type NavTabId =
  | 'dashboard'
  | 'students'
  | 'teachers'
  | 'classes'
  | 'timetable'
  | 'homework'
  | 'attendance'
  | 'exams'
  | 'fees'
  | 'idCards'
  | 'academicYears'
  | 'reports'
  | 'settings'
  | 'architecture'
  | 'profile'
  | 'myProfile'
  | 'myAttendance'
  | 'myResults'
  | 'myFees'
  | 'childTimetable'
  | 'childHomework'
  | 'childAttendance'
  | 'childResults'
  | 'childFees';

type NavGroupId = 'overview' | 'academics' | 'operations' | 'portal' | 'account';

interface NavItem {
  id: NavTabId;
  group: NavGroupId;
  labelKey: TranslationKey;
  icon: React.ComponentType<{ className?: string }>;
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    group: 'overview',
    labelKey: 'navDashboard',
    icon: LayoutDashboard,
    roles: ['admin', 'teacher', 'student', 'parent', 'accountant'],
  },

  // Staff Academics
  { id: 'students', group: 'academics', labelKey: 'navStudents', icon: GraduationCap, roles: ['admin', 'teacher', 'accountant'] },
  { id: 'teachers', group: 'academics', labelKey: 'navTeachers', icon: Users, roles: ['admin'] },
  { id: 'classes', group: 'academics', labelKey: 'navClasses', icon: BookOpen, roles: ['admin', 'teacher'] },
  { id: 'timetable', group: 'academics', labelKey: 'navTimetable', icon: CalendarDays, roles: ['admin', 'teacher', 'student'] },
  { id: 'homework', group: 'academics', labelKey: 'navHomework', icon: BookMarked, roles: ['admin', 'teacher', 'student'] },
  { id: 'attendance', group: 'academics', labelKey: 'navAttendance', icon: ClipboardCheck, roles: ['admin', 'teacher'] },
  { id: 'exams', group: 'academics', labelKey: 'navExams', icon: FileSpreadsheet, roles: ['admin', 'teacher'] },

  // Staff Finance, Records & System
  { id: 'fees', group: 'operations', labelKey: 'navFees', icon: Wallet, roles: ['admin', 'accountant'] },
  { id: 'idCards', group: 'operations', labelKey: 'navIdCardsCerts', icon: CreditCard, roles: ['admin'] },
  { id: 'academicYears', group: 'operations', labelKey: 'navAcademicYears', icon: CalendarRange, roles: ['admin'] },
  { id: 'reports', group: 'operations', labelKey: 'navReports', icon: Printer, roles: ['admin', 'teacher', 'accountant'] },
  { id: 'settings', group: 'operations', labelKey: 'navSettings', icon: Settings, roles: ['admin'] },
  { id: 'architecture', group: 'operations', labelKey: 'navArchitecture', icon: Network, roles: ['admin'] },

  // Student-only navigation
  { id: 'myProfile', group: 'portal', labelKey: 'navMyProfile', icon: GraduationCap, roles: ['student'] },
  { id: 'myAttendance', group: 'portal', labelKey: 'navMyAttendance', icon: ClipboardCheck, roles: ['student'] },
  { id: 'myResults', group: 'portal', labelKey: 'navMyResults', icon: FileSpreadsheet, roles: ['student'] },
  { id: 'myFees', group: 'portal', labelKey: 'navMyFees', icon: Wallet, roles: ['student'] },

  // Parent-only navigation
  { id: 'childTimetable', group: 'portal', labelKey: 'navChildTimetable', icon: CalendarDays, roles: ['parent'] },
  { id: 'childHomework', group: 'portal', labelKey: 'navChildHomework', icon: BookMarked, roles: ['parent'] },
  { id: 'childAttendance', group: 'portal', labelKey: 'navChildAttendance', icon: ClipboardCheck, roles: ['parent'] },
  { id: 'childResults', group: 'portal', labelKey: 'navChildResults', icon: FileSpreadsheet, roles: ['parent'] },
  { id: 'childFees', group: 'portal', labelKey: 'navChildFees', icon: Wallet, roles: ['parent'] },

  // Shared Account / Password page
  {
    id: 'profile',
    group: 'account',
    labelKey: 'navProfile',
    icon: UserCircle,
    roles: ['admin', 'teacher', 'student', 'parent', 'accountant'],
  },
];

const GROUP_ORDER: NavGroupId[] = ['overview', 'academics', 'operations', 'portal', 'account'];

interface AppShellProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  children: React.ReactNode;
}

export function AppShell({ activeTab, onSelectTab, children }: AppShellProps) {
  const { user, settings, logout } = useAuth();
  const { theme, toggleTheme, lang, setLang, tr } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const visibleNav = useMemo(
    () => (user ? NAV_ITEMS.filter((item) => item.roles.includes(user.role)) : []),
    [user]
  );

  const filteredQuickPages = useMemo(() => {
    const q = quickQuery.trim().toLowerCase();
    if (!q) return visibleNav;
    return visibleNav.filter((item) => tr(item.labelKey).toLowerCase().includes(q) || item.id.toLowerCase().includes(q));
  }, [quickQuery, visibleNav, tr]);

  if (!user) return null;

  const currentItem = visibleNav.find((item) => item.id === activeTab) || visibleNav[0];

  const roleLabel =
    user.role === 'admin'
      ? tr('roleAdmin')
      : user.role === 'teacher'
      ? tr('roleTeacher')
      : user.role === 'student'
      ? tr('roleStudent')
      : user.role === 'parent'
      ? tr('roleParent')
      : tr('roleAccountant');

  const groupHeading = (group: NavGroupId) => {
    if (group === 'overview') return null;
    if (group === 'academics') return lang === 'so' ? 'Waxbarashada' : 'Academics';
    if (group === 'operations') return lang === 'so' ? 'Maaliyadda & Maamulka' : 'Finance & Admin';
    if (group === 'portal') return lang === 'so' ? 'Xogta Gaarka ah' : 'Portal';
    return lang === 'so' ? 'Akoonka' : 'Account';
  };

  const initials =
    user.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'U';

  const handleNavClick = (id: NavTabId) => {
    onSelectTab(id);
    setMobileOpen(false);
    setQuickQuery('');
    setSearchFocused(false);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && filteredQuickPages.length > 0) {
      e.preventDefault();
      handleNavClick(filteredQuickPages[0].id);
    } else if (e.key === 'Escape') {
      setQuickQuery('');
      setSearchFocused(false);
    }
  };

  return (
    <div className="min-h-screen app-ambient-bg lg:p-4 text-slate-900 dark:text-slate-100 print:p-0 print:bg-white">
      <div className="mx-auto max-w-[1460px] min-h-screen lg:min-h-[calc(100vh-2rem)] flex lg:rounded-[30px] glass-shell overflow-hidden print:rounded-none print:border-0 print:shadow-none print:block">
        {/* Mobile Sidebar Backdrop */}
        {mobileOpen && (
          <div
            className="fixed inset-0 z-30 bg-slate-950/50 backdrop-blur-sm lg:hidden no-print"
            onClick={() => setMobileOpen(false)}
          />
        )}

        {/* Luminous Frosted Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-40 w-68 bg-white/85 dark:bg-slate-900/90 lg:bg-white/45 lg:dark:bg-slate-900/45 backdrop-blur-2xl flex flex-col border-r border-white/75 dark:border-white/10 transform transition-transform duration-200 lg:static lg:translate-x-0 no-print ${
            mobileOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full'
          }`}
        >
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/55 dark:border-white/10">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-blue-600 p-0.5 shadow-md shadow-indigo-500/25 shrink-0 flex items-center justify-center">
                <div className="w-full h-full rounded-[14px] bg-white/95 dark:bg-slate-950/90 flex items-center justify-center overflow-hidden">
                  <SchoolCrest className="w-7 h-7" logoUrl={settings?.schoolLogoUrl} />
                </div>
              </div>
              <div className="min-w-0">
                <div className="font-display font-bold text-sm tracking-tight text-slate-900 dark:text-white truncate">
                  {settings?.schoolName || tr('appName')}
                </div>
                <div className="text-[11px] font-mono text-indigo-600 dark:text-indigo-300 font-medium truncate">
                  {settings?.academicYear || '2026-2027'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-white/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-white/10 lg:hidden"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="flex-1 px-3 py-4 space-y-4 overflow-y-auto">
            {GROUP_ORDER.map((group) => {
              const items = visibleNav.filter((item) => item.group === group);
              if (items.length === 0) return null;
              const heading = groupHeading(group);
              return (
                <div key={group} className="space-y-1">
                  {heading && (
                    <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500/80 dark:text-slate-400/80">
                      {heading}
                    </div>
                  )}
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNavClick(item.id)}
                        className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-2xl text-sm transition-all whitespace-nowrap ${
                          active
                            ? 'bg-white/90 dark:bg-white/12 text-slate-950 dark:text-white font-semibold shadow-sm border border-white dark:border-white/15'
                            : 'text-slate-700 dark:text-slate-300 font-medium hover:bg-white/60 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white border border-transparent'
                        }`}
                      >
                        <span
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                            active
                              ? 'bg-gradient-to-br from-indigo-500 via-violet-500 to-blue-600 text-white shadow-md shadow-indigo-500/35'
                              : 'bg-white/70 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border border-slate-200/70 dark:border-white/10'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="truncate">{tr(item.labelKey)}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </nav>

          <div className="p-3.5 border-t border-slate-200/55 dark:border-white/10 space-y-2.5 bg-white/35 dark:bg-slate-950/35">
            <button
              type="button"
              onClick={() => handleNavClick('profile')}
              className="w-full flex items-center gap-3 px-2 py-1.5 rounded-2xl hover:bg-white/65 dark:hover:bg-white/10 text-left transition-colors"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-sky-500 flex items-center justify-center text-xs font-display font-bold text-white shadow-sm shrink-0">
                {initials}
              </div>
              <div className="min-w-0 text-xs">
                <div className="font-semibold text-slate-900 dark:text-white truncate">{user.name}</div>
                <div className="text-slate-500 dark:text-slate-400 truncate">{roleLabel}</div>
              </div>
            </button>
            <button
              type="button"
              onClick={logout}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-white/80 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 dark:bg-white/10 dark:hover:bg-rose-950/50 dark:text-slate-200 dark:hover:text-rose-300 border border-white/90 dark:border-white/10 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{tr('signOut')}</span>
            </button>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="sticky top-0 z-20 bg-white/55 dark:bg-slate-900/55 backdrop-blur-2xl border-b border-white/75 dark:border-white/10 px-4 sm:px-6 py-3 flex items-center justify-between gap-3 no-print">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="p-2 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-white dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 lg:hidden shrink-0 shadow-xs"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>

              <div className="min-w-0 shrink-0">
                <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white truncate">
                  {currentItem ? tr(currentItem.labelKey) : tr('navDashboard')}
                </h1>
              </div>

              {/* Interactive Quick-Jump Page Search */}
              <div className="relative hidden md:block max-w-xs w-full ml-3">
                <Search className="w-4 h-4 text-slate-400 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={quickQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
                  onChange={(e) => {
                    setQuickQuery(e.target.value);
                    setSearchFocused(true);
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder={lang === 'so' ? 'Raadi bogagga...' : 'Quick jump to page...'}
                  className="w-full pl-9 pr-3 py-1.5 rounded-full text-xs sm:text-sm bg-white/75 dark:bg-slate-950/60 border border-white/90 dark:border-white/15 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 shadow-inner"
                />
                {searchFocused && quickQuery.trim().length > 0 && (
                  <div className="absolute left-0 right-0 mt-1.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-white/90 dark:border-white/15 shadow-xl py-1.5 z-30 max-h-64 overflow-y-auto">
                    {filteredQuickPages.length === 0 ? (
                      <div className="px-3.5 py-2 text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'so' ? 'Bog lama helin' : 'No matching page'}
                      </div>
                    ) : (
                      filteredQuickPages.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleNavClick(item.id);
                            }}
                            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-indigo-50/90 dark:hover:bg-indigo-950/60 hover:text-indigo-700 dark:hover:text-indigo-300 text-left"
                          >
                            <Icon className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                            <span className="truncate">{tr(item.labelKey)}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {/* Language Switcher */}
              <div className="flex items-center rounded-full border border-white/90 dark:border-white/15 p-0.5 bg-white/75 dark:bg-slate-800/80 shadow-xs">
                <Globe className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-300 mx-1.5 hidden sm:block" />
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-full transition-all whitespace-nowrap shrink-0 ${
                    lang === 'en'
                      ? 'bg-gradient-to-r from-indigo-500 to-blue-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLang('so')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-full transition-all whitespace-nowrap shrink-0 ${
                    lang === 'so'
                      ? 'bg-gradient-to-r from-indigo-500 to-blue-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  SO
                </button>
              </div>

              {/* Dark / Light Mode Toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                className="w-9 h-9 rounded-full border border-white/90 dark:border-white/15 bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-amber-300 hover:bg-white dark:hover:bg-slate-700 flex items-center justify-center shadow-xs transition-all"
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Profile Quick Button */}
              <button
                type="button"
                onClick={() => handleNavClick('profile')}
                className="w-9 h-9 rounded-full bg-gradient-to-br from-indigo-500 via-violet-500 to-sky-500 text-white font-display font-bold text-xs flex items-center justify-center shadow-md shadow-indigo-500/25 hover:scale-105 transition-transform shrink-0"
                title={user.name}
                aria-label={tr('navProfile')}
              >
                {initials}
              </button>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 w-full mx-auto print:p-0 print:max-w-none saas-fade-in">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
