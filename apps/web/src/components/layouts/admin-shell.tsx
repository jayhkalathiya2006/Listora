'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  Activity,
  ChevronDown,
  CreditCard,
  HeadphonesIcon,
  LayoutDashboard,
  LogOut,
  Moon,
  MoreHorizontal,
  ReceiptText,
  ShieldCheck,
  Sun,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { apiFetch, ApiError, setAccessToken } from '@/lib/api-client';
import {
  BACK,
  CorbelAvatar,
  CorbelOdometer,
  CorbelPillTabs,
  CorbelRiseTitle,
  EXPO,
  initialsOf,
  useCorbelAppearance,
  type CorbelTheme,
  type PillTabItem,
} from '@/components/ui/corbel-ui';

interface AdminMe {
  id: string;
  fullName: string;
  email: string;
}

type AdminTabId = 'dashboard' | 'users' | 'plans' | 'refunds' | 'tickets' | 'audit-logs';

const ADMIN_NAV: Array<{
  id: AdminTabId;
  href: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
}> = [
  { id: 'dashboard', href: '/admin/dashboard', label: 'Overview', shortLabel: 'Overview', icon: LayoutDashboard },
  { id: 'users', href: '/admin/users', label: 'Users (Read-Only)', shortLabel: 'Users', icon: Users },
  { id: 'plans', href: '/admin/plans', label: 'Pricing Plans', shortLabel: 'Plans', icon: CreditCard },
  { id: 'refunds', href: '/admin/refunds', label: 'Refund Requests', shortLabel: 'Refunds', icon: ReceiptText },
  { id: 'tickets', href: '/admin/tickets', label: 'Support Tickets', shortLabel: 'Tickets', icon: HeadphonesIcon },
  { id: 'audit-logs', href: '/admin/audit-logs', label: 'Audit Logs', shortLabel: 'Logs', icon: Activity },
];

function useMedia(query: string) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const sync = () => setOn(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, [query]);
  return on;
}

function resolveAdminTab(pathname: string): AdminTabId | null {
  if (pathname.startsWith('/admin/users')) return 'users';
  if (pathname.startsWith('/admin/plans')) return 'plans';
  if (pathname.startsWith('/admin/refunds')) return 'refunds';
  if (pathname.startsWith('/admin/tickets')) return 'tickets';
  if (pathname.startsWith('/admin/audit-logs')) return 'audit-logs';
  if (pathname === '/admin/dashboard') return 'dashboard';
  return null;
}

export function AdminShell({
  children,
  title,
  subtitle,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { palette } = useCorbelAppearance();
  const [adminTheme, setAdminTheme] = useState<CorbelTheme>('dark');
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const tabsWrapRef = useRef<HTMLDivElement>(null);
  const wideTabs = useMedia('(min-width: 1440px)');

  useEffect(() => {
    if (wideTabs) setMoreMenuOpen(false);
  }, [wideTabs]);

  const {
    data: admin,
    isLoading: loading,
    isError: authError,
    error: authErrorObj,
    refetch: refetchAdminAuth,
  } = useQuery({
    queryKey: ['admin-auth-me'],
    queryFn: () => apiFetch<AdminMe>('/admin/auth/me', { scope: 'admin' }),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const isAdminAuthRedirect =
    authError &&
    (!(authErrorObj instanceof ApiError) ||
      authErrorObj.status === 401 ||
      authErrorObj.status === 403);

  useEffect(() => {
    if (isAdminAuthRedirect) {
      router.replace('/admin/login');
    }
  }, [isAdminAuthRedirect, router]);

  const { data: adminDash } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () =>
      apiFetch<{ users?: { active?: number } }>('/admin/dashboard', { scope: 'admin' }),
    enabled: Boolean(admin),
    staleTime: 60_000,
  });

  const navigate = useCallback(
    (href: string) => {
      setMoreMenuOpen(false);
      setMobileMenuOpen(false);
      router.push(href);
    },
    [router],
  );

  function toggleAdminTheme(btn?: HTMLElement | null) {
    const next: CorbelTheme = adminTheme === 'dark' ? 'light' : 'dark';
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void> };
    };
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!doc.startViewTransition || reduceMotion || !btn) {
      setAdminTheme(next);
      return;
    }
    const r = btn.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const end = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );
    doc
      .startViewTransition(() => setAdminTheme(next))
      .ready.then(() => {
        document.documentElement.animate(
          {
            clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`],
          },
          {
            duration: 620,
            easing: 'cubic-bezier(.65,0,.35,1)',
            pseudoElement: '::view-transition-new(root)',
          },
        );
      })
      .catch(() => undefined);
  }

  async function handleLogout() {
    await apiFetch('/admin/auth/logout', { method: 'POST', scope: 'admin' }).catch(() => undefined);
    setAccessToken('admin', null);
    queryClient.clear();
    router.push('/admin/login');
  }

  if (loading) {
    return (
      <div
        data-theme={adminTheme}
        data-palette={palette}
        className="cb cb-admin min-h-screen flex items-center justify-center text-sm"
      >
        <div className="cb-pane px-6 py-4 font-semibold">Verifying Super Admin Session...</div>
      </div>
    );
  }

  if (!admin) {
    if (authError && !isAdminAuthRedirect) {
      return (
        <div
          data-theme={adminTheme}
          data-palette={palette}
          className="cb cb-admin min-h-screen flex items-center justify-center p-4 text-sm"
        >
          <div className="cb-pane max-w-md p-6 text-center space-y-3">
            <p className="font-bold">Unable to reach governance API</p>
            <p className="cb-muted text-xs">
              {authErrorObj instanceof Error ? authErrorObj.message : 'Service temporarily unavailable.'}
            </p>
            <button type="button" onClick={() => refetchAdminAuth()} className="cb-btn cb-btn-ink cb-btn-sm">
              Retry Connection
            </button>
          </div>
        </div>
      );
    }
    return null;
  }

  const curTab = resolveAdminTab(pathname);
  const shownTabs = wideTabs ? ADMIN_NAV : ADMIN_NAV.slice(0, 4);
  const overflowTabs = wideTabs ? [] : ADMIN_NAV.slice(4);
  const curInMore = curTab !== null && overflowTabs.some((t) => t.id === curTab);
  const tabValue: AdminTabId | 'more' | null = curInMore ? 'more' : curTab;

  const tabItems: PillTabItem<AdminTabId | 'more'>[] = [
    ...shownTabs.map((t) => ({ id: t.id, label: t.label })),
    ...(overflowTabs.length
      ? [
          {
            id: 'more' as const,
            label: 'More',
            current: false,
            trail: (
              <ChevronDown
                size={14}
                strokeWidth={2.4}
                aria-hidden="true"
                className={`-ml-0.5 transition-transform ${moreMenuOpen ? 'rotate-180' : ''}`}
              />
            ),
          },
        ]
      : []),
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-theme={adminTheme}
        data-palette={palette}
        className="cb cb-admin relative isolate min-h-screen w-full min-w-0 overflow-x-clip lg:h-dvh lg:overflow-hidden"
      >
        <div
          className="cb-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden lg:absolute"
          aria-hidden="true"
        >
          <i />
          <i />
          <i />
        </div>

        <div className="relative mx-auto flex w-full max-w-[100rem] flex-col lg:h-full">
          {/* Floating Corbel Admin Dock */}
          <div className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 flex justify-center lg:absolute lg:inset-x-auto lg:bottom-0 lg:left-5 lg:top-0 lg:items-center">
            <motion.nav
              aria-label="Governance navigation"
              className="relative flex gap-1 rounded-full bg-(--cb-dock) p-1.5 text-(--cb-on-dock) shadow-[0_20px_40px_-18px_rgba(10,20,30,.5)] lg:flex-col lg:p-2 [.cb[data-theme=dark]_&]:shadow-[inset_0_0_0_1px_var(--cb-line),0_20px_40px_-18px_rgba(0,0,0,.6)] [.cb[data-theme=dark]_&]:backdrop-blur-[18px]"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, ease: EXPO }}
            >
              {ADMIN_NAV.slice(0, 4).map((item) => {
                const on = curTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.href)}
                    aria-current={on ? 'page' : undefined}
                    aria-label={item.label}
                    className={`cb-dock-btn ${item.id === 'refunds' || item.id === 'plans' ? 'max-lg:hidden' : ''}`}
                  >
                    <item.icon size={18} aria-hidden="true" />
                    <span className="cb-tipr">{item.label}</span>
                  </button>
                );
              })}

              {ADMIN_NAV.slice(4).map((item) => {
                const on = curTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.href)}
                    aria-current={on ? 'page' : undefined}
                    aria-label={item.label}
                    className="cb-dock-btn max-lg:hidden"
                  >
                    <item.icon size={18} aria-hidden="true" />
                    <span className="cb-tipr">{item.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="More pages"
                aria-expanded={mobileMenuOpen}
                className="cb-dock-btn lg:hidden"
              >
                <MoreHorizontal size={18} aria-hidden="true" />
              </button>

              <span
                className="mx-1 my-2.5 w-px bg-white/15 lg:mx-2.5 lg:my-1 lg:h-px lg:w-auto"
                aria-hidden="true"
              />

              <button
                type="button"
                onClick={(e) => toggleAdminTheme(e.currentTarget)}
                aria-label={adminTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                className="cb-dock-btn"
              >
                {adminTheme === 'dark' ? (
                  <Sun size={18} aria-hidden="true" />
                ) : (
                  <Moon size={18} aria-hidden="true" />
                )}
                <span className="cb-tipr">
                  {adminTheme === 'dark' ? 'Light theme' : 'Dark theme'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                aria-label="Admin Sign Out"
                className="cb-dock-btn"
              >
                <LogOut size={18} aria-hidden="true" />
                <span className="cb-tipr">Admin Sign Out</span>
              </button>
            </motion.nav>
          </div>

          {/* Top Bar */}
          <motion.header
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3.5 px-4 pb-3 pt-4 sm:px-6 lg:grid-cols-[auto_1fr_auto] lg:gap-5 lg:pb-4 lg:pl-26 lg:pr-7 lg:pt-5"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EXPO }}
          >
            <Link href="/admin/dashboard" className="inline-flex min-w-0 items-center gap-2.5">
              <span className="grid h-10 w-10 flex-none place-items-center rounded-[13px] bg-amber-500/15 border border-amber-500/30 text-amber-400">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <span className="grid min-w-0 leading-[1.2]">
                <b className="truncate text-[17px] font-bold tracking-tight">Super Admin</b>
                <small className="cb-muted whitespace-nowrap text-xs max-xl:hidden">
                  Governance Console
                </small>
              </span>
            </Link>

            <div ref={tabsWrapRef} className="relative hidden min-w-0 justify-self-center lg:block">
              <CorbelPillTabs<AdminTabId | 'more'>
                variant="ink"
                label="Admin navigation"
                value={tabValue}
                onSelect={(v) => {
                  if (v !== 'more') {
                    const target = ADMIN_NAV.find((t) => t.id === v);
                    if (target) navigate(target.href);
                    return;
                  }
                  setMoreMenuOpen((o) => !o);
                }}
                items={tabItems}
              />

              <AnimatePresence>
                {moreMenuOpen && overflowTabs.length > 0 && (
                  <motion.div
                    className="cb-float absolute right-0 top-[calc(100%+10px)] z-50 w-59 rounded-[20px] p-1.5"
                    initial={{ opacity: 0, y: -6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ duration: 0.25, ease: BACK }}
                  >
                    <ul className="m-0 grid list-none gap-0.5 p-0">
                      {overflowTabs.map((item) => {
                        const on = curTab === item.id;
                        return (
                          <li key={item.id}>
                            <button
                              type="button"
                              onClick={() => navigate(item.href)}
                              className={`flex h-10 w-full items-center gap-3 rounded-[14px] px-3 text-left text-[13.5px] font-semibold transition-colors ${
                                on
                                  ? 'bg-(--cb-pill) text-(--cb-on-pill)'
                                  : 'hover:bg-(--cb-well)'
                              }`}
                            >
                              <item.icon size={17} aria-hidden="true" />
                              {item.label}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="flex items-center gap-2.5 justify-self-end">
              <div
                className="grid h-10 w-10 place-items-center rounded-full bg-(--cb-glass-2) p-0.5 shadow-[inset_0_0_0_1px_var(--cb-rim)]"
                title={`${admin.fullName} (${admin.email})`}
              >
                <CorbelAvatar initials={initialsOf(admin.fullName)} hue={38} size={34} />
              </div>
            </div>
          </motion.header>

          {/* Main Admin Content */}
          <main className="cb-scroll min-w-0 flex-1 px-4 pb-27.5 sm:px-6 lg:overflow-y-auto lg:pb-10 lg:pl-26 lg:pr-7">
            <div className="mb-5 flex min-h-11 flex-wrap items-center gap-x-[clamp(16px,2vw,32px)] gap-y-2.5">
              <div className="min-w-0">
                <CorbelRiseTitle key={pathname} text={title} />
                {subtitle && <p className="cb-muted mt-1 text-xs sm:text-[13px]">{subtitle}</p>}
              </div>

              <Link
                href="/admin/users"
                className="ml-auto inline-flex h-8.5 items-center gap-1.75 rounded-full bg-(--cb-mint) pl-3 pr-3.25 text-[13px] font-semibold text-[#14202a]"
              >
                <span className="cb-ping relative h-1.75 w-1.75 rounded-full bg-current" aria-hidden="true" />
                <CorbelOdometer value={adminDash?.users?.active ?? 0} />
                <span className="font-medium max-sm:hidden">active sellers</span>
              </Link>
            </div>

            <motion.div
              key={pathname}
              initial={{ opacity: 0.92, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: EXPO }}
            >
              {children}
            </motion.div>
          </main>
        </div>

        {/* Mobile Admin More Sheet */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <>
              <motion.button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="fixed inset-0 z-44 bg-black/40 backdrop-blur-[2px] lg:hidden"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              />
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label="Governance pages"
                className="cb-float cb-scroll fixed inset-x-3 bottom-[calc(max(12px,env(safe-area-inset-bottom))+68px)] z-45 mx-auto max-h-[calc(100dvh-110px)] max-w-97.5 overflow-y-auto rounded-3xl p-2.5 lg:hidden"
                initial={{ opacity: 0, y: 16, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 10, scale: 0.98 }}
                transition={{ duration: 0.3, ease: BACK }}
              >
                <div className="flex items-center justify-between px-2.5 pb-1 pt-1">
                  <p className="text-[15px] font-bold">Governance</p>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="cb-muted grid h-9 w-9 place-items-center rounded-full hover:bg-(--cb-well)"
                  >
                    <X size={18} />
                  </button>
                </div>
                <ul className="m-0 grid list-none gap-0.5 p-0">
                  {ADMIN_NAV.map((item) => {
                    const on = curTab === item.id;
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => navigate(item.href)}
                          className={`flex h-10 w-full items-center gap-3 rounded-[14px] px-3 text-left text-[14px] font-semibold ${
                            on
                              ? 'bg-(--cb-pill) text-(--cb-on-pill)'
                              : 'hover:bg-(--cb-well)'
                          }`}
                        >
                          <item.icon size={17} aria-hidden="true" />
                          {item.label}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
