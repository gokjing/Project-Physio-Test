'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Columns3,
  FileUp,
  LogOut,
  Menu,
  PieChart,
  UserRoundCheck,
  X,
  ClipboardList,
  FileText,
  Settings,
  ShieldCheck,
  UserRoundCog,
  UserCircle,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { DASHBOARD_ACCESS_MODULES } from '../constants/dashboard-access';
import { AuthUser } from '../types/auth';
import { apiRequest } from './dashboard-api';

const navigationIcons = {
  '/performance/overview': BarChart3,
  '/performance/daily': Activity,
  '/performance/therapists': UserRoundCheck,
  '/performance/clients-profile': Users,
  '/performance/insights': PieChart,
  '/operations/daily': Activity,
  '/operations/appointments': CalendarDays,
  '/operations/backlog': ClipboardList,
  '/operations/channeling': UserRoundCheck,
  '/crm/partners-hub': Building2,
  '/crm/pipeline': Columns3,
  '/crm/referral-performance': PieChart,
  '/reports/om-commissions': FileText,
  '/reports/partners-commissions': FileText,
  '/reports/therapists-abr': FileText,
  '/reports/pdf-export': FileText,
  '/hr/employees': Users,
  '/hr/abr': ClipboardList,
  '/hr/leave': CalendarDays,
  '/account': UserCircle,
} as const;

const coreNavigation = DASHBOARD_ACCESS_MODULES
  .filter(section => section.title !== 'Admin')
  .map(section => ({
    title: section.title,
    items: section.pages.map(page => ({
      ...page,
      icon: navigationIcons[page.href as keyof typeof navigationIcons],
    })),
  })) as NavigationSection[];

type NavigationSection = {
  title: string;
  items: Array<{
    href: string;
    icon: LucideIcon;
    label: string;
    permission: string;
  }>;
};

function getNavigation(user: AuthUser | null) {
  if (!user) return [];

  const permissions = user.permissions || [];
  const isSuperAdmin = user.role === 'super_admin';

  const hasPermission = (permKey?: string) => {
    if (isSuperAdmin) return true;
    if (!permKey) return true;
    return permissions.includes(permKey as any);
  };

  // Filter core navigation items dynamically
  const filteredNavigation = coreNavigation
    .map(section => ({
      ...section,
      items: section.items.filter(item => hasPermission(item.permission)),
    }))
    .filter(section => section.items.length > 0);

  const canAdmin = user.role === 'admin' || isSuperAdmin;
  const canUseAdminImport = Boolean(
    canAdmin
    || user.role === 'manager'
    || permissions.some(permission => permission.startsWith('import.'))
  );

  if (canAdmin || canUseAdminImport) {
    const adminItems = [
      { href: '/admin/users', label: 'Users', icon: UserRoundCog, permission: 'admin.users.read' },
      { href: '/admin/audit', label: 'Audit', icon: ShieldCheck, permission: 'audit.logs.read' },
      { href: '/admin/import', label: 'Import', icon: FileUp, permission: 'admin.import.read' },
      ...(isSuperAdmin ? [{ href: '/admin/automation', label: 'Automation', icon: Settings, permission: 'super_admin' }] : []),
    ].filter(item => hasPermission(item.permission));

    if (adminItems.length > 0) {
      filteredNavigation.push({
        title: 'Admin',
        items: adminItems,
      });
    }
  }

  return filteredNavigation;
}

export default function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const navigation = useMemo(() => getNavigation(user), [user]);

  useEffect(() => {
    apiRequest<{ user: AuthUser }>('/api/auth/me')
      .then(result => setUser(result.data.user))
      .catch(() => setUser(null))
      .finally(() => setAuthLoading(false));
  }, []);

  const activeHeader = useMemo(() => {
    for (const section of coreNavigation) {
      const active = section.items.find(item => pathname === item.href);
      if (active) return { parent: section.title, title: active.label };
    }
    const adminItems = [
      { href: '/admin/users', label: 'Users', parent: 'Admin' },
      { href: '/admin/audit', label: 'Audit', parent: 'Admin' },
      { href: '/admin/import', label: 'Import', parent: 'Admin' },
      { href: '/admin/automation', label: 'Automation', parent: 'Admin' },
    ];
    const adminActive = adminItems.find(item => pathname === item.href);
    if (adminActive) return { parent: adminActive.parent, title: adminActive.label };

    return { parent: 'Physio & Rehab Center', title: 'Workspace' };
  }, [pathname]);

  return (
    <div className={`dashboard-shell min-h-screen bg-brand-surface text-brand-blackberry ${isSidebarCollapsed ? 'dashboard-shell-collapsed' : ''}`}>
      <aside
        className={`dashboard-sidebar fixed inset-y-0 left-0 z-40 w-[264px] flex-col overflow-y-auto bg-brand-blackberry px-4 py-5 text-white transition lg:top-0 lg:flex lg:h-screen ${
          isMenuOpen ? 'flex' : 'hidden'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <Link
            aria-label="Physio & Rehab Center Workspace"
            href="/performance/overview"
            className={`group relative flex min-w-0 flex-1 items-center gap-2 ${isSidebarCollapsed ? 'lg:justify-center' : ''}`}
          >
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-brand-pool text-brand-blackberry transition-transform duration-200 group-hover:scale-105">
              <BriefcaseBusiness className="h-5 w-5" />
            </span>
            <span className={`grid min-w-0 flex-1 ${isSidebarCollapsed ? 'lg:hidden' : ''}`}>
              <span className="block whitespace-nowrap text-xs font-black uppercase text-brand-pool">Physio &amp; Rehab Center</span>
              <span className="block whitespace-nowrap text-sm font-black">Workspace</span>
            </span>
            {isSidebarCollapsed && (
              <span className="pointer-events-none fixed left-[84px] z-50 ml-3 opacity-0 scale-95 translate-x-[-10px] group-hover:translate-x-0 group-hover:opacity-100 group-hover:scale-100 transition-all duration-150 rounded-lg bg-brand-primary border border-white/10 px-3 py-1.5 text-xs font-black text-white shadow-soft whitespace-nowrap">
                Physio &amp; Rehab Center Workspace
              </span>
            )}
          </Link>
          <button
            type="button"
            className="grid h-9 w-9 place-items-center rounded-lg border border-white/15 text-brand-lavender lg:hidden"
            aria-label="Close navigation"
            onClick={() => setIsMenuOpen(false)}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav 
          className={`mt-8 ${isSidebarCollapsed ? 'flex flex-col gap-2.5' : 'space-y-6'}`} 
          aria-label="Dashboard navigation"
        >
          {navigation.map((section, sectionIndex) => (
            <section 
              key={`${section.title}-${sectionIndex}`}
              className={isSidebarCollapsed ? 'contents' : ''}
            >
              {sectionIndex > 0 && isSidebarCollapsed && (
                <div className="border-t border-white/10 mx-2 lg:block hidden" aria-hidden="true" />
              )}
              <p className={`px-2 text-xs font-black uppercase text-brand-lavender/70 ${isSidebarCollapsed ? 'lg:sr-only lg:hidden' : ''}`}>{section.title}</p>
              <div className={isSidebarCollapsed ? 'contents' : 'mt-2 grid gap-1'}>
                {section.items.map(item => {
                  const Icon = item.icon;
                  const active = pathname === item.href;

                  return (
                    <Link
                      href={item.href}
                      key={item.href}
                      onClick={() => setIsMenuOpen(false)}
                      aria-label={item.label}
                      className={`group relative flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm font-bold transition ${
                        isSidebarCollapsed ? 'lg:justify-center lg:px-0' : ''
                      } ${
                        active
                          ? 'bg-brand-primary text-white'
                          : 'text-brand-lavender hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className={`h-4 w-4 shrink-0 transition-transform duration-200 group-hover:scale-110 ${active ? 'text-brand-pool' : ''}`} />
                      <span className={isSidebarCollapsed ? 'lg:sr-only lg:hidden' : ''}>{item.label}</span>
                      {isSidebarCollapsed && (
                        <span className="pointer-events-none fixed left-[84px] z-50 ml-3 opacity-0 scale-95 translate-x-[-10px] group-hover:translate-x-0 group-hover:opacity-100 group-hover:scale-100 transition-all duration-150 rounded-lg bg-brand-primary border border-white/10 px-3 py-1.5 text-xs font-black text-white shadow-soft whitespace-nowrap">
                          {item.label}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </nav>

        <div className={`mt-7 rounded-lg border border-white/10 bg-white/10 p-3 ${isSidebarCollapsed ? 'lg:hidden' : ''}`}>
          {authLoading ? (
            <p className="text-sm font-semibold text-brand-lavender">Checking session...</p>
          ) : user ? (
            <UserPanel user={user} onSignedOut={() => window.location.assign('/login')} />
          ) : (
            <div className="grid gap-1">
              <p className="text-sm font-black text-white">UI preview</p>
              <p className="text-xs font-semibold text-brand-lavender/80">
                Live data stays protected while sign-in is paused.
              </p>
            </div>
          )}
        </div>

        <button
          aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className={`group relative mt-auto hidden min-h-10 w-full items-center rounded-lg border border-white/15 bg-white/10 px-3 text-sm font-black text-brand-lavender transition hover:bg-white hover:text-brand-primary lg:flex ${
            isSidebarCollapsed ? 'justify-center' : 'justify-between'
          }`}
          onClick={() => setIsSidebarCollapsed(current => !current)}
          type="button"
        >
          {!isSidebarCollapsed && <span>Collapse</span>}
          {isSidebarCollapsed ? <ChevronRight className="h-4 w-4 shrink-0" /> : <ChevronLeft className="h-4 w-4 shrink-0" />}
          {isSidebarCollapsed && (
            <span className="pointer-events-none fixed left-[84px] z-50 ml-3 opacity-0 scale-95 translate-x-[-10px] group-hover:translate-x-0 group-hover:opacity-100 group-hover:scale-100 transition-all duration-150 rounded-lg bg-brand-primary border border-white/10 px-3 py-1.5 text-xs font-black text-white shadow-soft whitespace-nowrap">
              Expand Sidebar
            </span>
          )}
        </button>
      </aside>

      {isMenuOpen && <button aria-label="Close menu overlay" className="fixed inset-0 z-30 bg-brand-blackberry/40 lg:hidden" onClick={() => setIsMenuOpen(false)} />}

      <main className="min-w-0">
        <header className="sticky top-0 z-20 flex min-h-[76px] items-end justify-between gap-3 border-b border-brand-border bg-brand-surface/95 px-4 pb-3 pt-4 backdrop-blur sm:px-6 lg:min-h-[92px] lg:items-start lg:px-8 lg:pb-4 lg:pt-7">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              className="grid h-10 w-10 place-items-center rounded-lg border border-brand-border bg-white lg:hidden"
              aria-label="Open navigation"
              onClick={() => setIsMenuOpen(true)}
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-xs font-black uppercase text-brand-primary">{activeHeader.parent}</p>
              <h1 className="truncate text-xl font-black sm:text-2xl">{activeHeader.title}</h1>
            </div>
          </div>
          {user && (
            <div className="hidden max-w-[280px] text-right sm:block">
              <p className="truncate text-sm font-black">{user.full_name}</p>
              <p className="truncate text-xs font-semibold uppercase text-slate-500">{user.role.replace('_', ' ')}</p>
            </div>
          )}
        </header>
        <div className="mx-auto max-w-[1540px] px-4 py-5 sm:px-6 lg:px-8">{children}</div>
      </main>
    </div>
  );
}

function UserPanel({ user, onSignedOut }: { user: AuthUser; onSignedOut: () => void }) {
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => null);
    onSignedOut();
  }

  return (
    <div className="grid gap-3">
      <div>
        <p className="truncate text-sm font-black">{user.full_name}</p>
        <p className="truncate text-xs font-semibold text-brand-lavender/75">{user.email}</p>
      </div>
      <button className="toolbar-button min-h-9 border-white/15 bg-white/10 text-brand-lavender hover:bg-white hover:text-brand-primary" disabled={busy} onClick={signOut} type="button">
        <LogOut className="h-4 w-4" />
        Sign out
      </button>
    </div>
  );
}
