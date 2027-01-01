'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  Bell,
  Box,
  ChevronDown,
  CreditCard,
  FileSpreadsheet,
  HeadphonesIcon,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Moon,
  MoreHorizontal,
  Palette,
  Plus,
  Rocket,
  Settings,
  Store,
  Sun,
  X,
  type LucideIcon,
} from 'lucide-react';
import { DEFAULT_BRAND_CONFIG } from '@listing/shared';
import { apiFetch, ApiError, setAccessToken } from '@/lib/api-client';
import { localFirstStore } from '@/lib/local-store';
import {
  BACK,
  CorbelAvatar,
  CorbelLogo,
  CorbelOdometer,
  CorbelPillTabs,
  CorbelRiseTitle,
  EXPO,
  initialsOf,
  useCorbelAppearance,
  type PillTabItem,
} from '@/components/ui/corbel-ui';

export interface UserProfileSummary {
  id: string;
  fullName: string;
  email: string;
  status: string;
}

interface BrandingState {
  companyName?: string;
  primaryColorHex: string;
  secondaryColorHex: string;
  logoUrl?: string;
}

interface HeaderNotification {
  id: string;
  title: string;
  body: string;
  actionUrl: string | null;
  isRead: boolean;
  createdAt: string;
}

type PrimaryTabId =
  | 'dashboard'
  | 'products'
  | 'seller-accounts'
  | 'publish'
  | 'listings'
  | 'subscription'
  | 'support';

const PRIMARY_TABS: Array<{
  id: PrimaryTabId;
  href: string;
  label: string;
  icon: LucideIcon;
}> = [
    { id: 'dashboard', href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'products', href: '/products', label: 'Products', icon: Box },
    { id: 'seller-accounts', href: '/seller-accounts', label: 'Seller Accounts', icon: Store },
    { id: 'publish', href: '/publish', label: 'Smart Publish', icon: Rocket },
    { id: 'listings', href: '/listings', label: 'Listings', icon: ListChecks },
    { id: 'subscription', href: '/subscription', label: 'Pricing & Plan', icon: CreditCard },
    { id: 'support', href: '/support', label: 'Support', icon: HeadphonesIcon },
  ];

const PHONE_MORE_GROUPS: Array<{
  id: string;
  label: string;
  items: Array<{ href: string; label: string; icon: LucideIcon }>;
}> = [
    {
      id: 'workspace',
      label: 'Selling & Publishing',
      items: [
        { href: '/seller-accounts', label: 'Seller Accounts', icon: Store },
        { href: '/products/new', label: 'Add Product', icon: Plus },
        { href: '/products/import', label: 'Excel / CSV Import', icon: FileSpreadsheet },
        { href: '/publish', label: 'Smart Publish', icon: Rocket },
        { href: '/listings', label: 'Listings & History', icon: ListChecks },
      ],
    },
    {
      id: 'account',
      label: 'Account & Tools',
      items: [
        { href: '/subscription', label: 'Pricing & Plan', icon: CreditCard },
        { href: '/support', label: 'Support Center', icon: HeadphonesIcon },
        { href: '/notifications', label: 'Notifications', icon: Bell },
        { href: '/branding', label: 'Company Branding', icon: Palette },
        { href: '/settings', label: 'Settings', icon: Settings },
      ],
    },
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

function resolvePrimaryTab(pathname: string): PrimaryTabId | null {
  if (pathname === '/dashboard') return 'dashboard';
  if (pathname.startsWith('/products')) return 'products';
  if (pathname.startsWith('/seller-accounts')) return 'seller-accounts';
  if (pathname.startsWith('/publish')) return 'publish';
  if (pathname.startsWith('/listings')) return 'listings';
  if (pathname.startsWith('/subscription')) return 'subscription';
  if (pathname.startsWith('/support')) return 'support';
  return null;
}

function resolveSubTabs(
  pathname: string,
): Array<{ href: string; label: string }> | null {
  if (pathname.startsWith('/products')) {
    return [
      { href: '/products', label: 'All Products' },
      { href: '/products/new', label: 'Add Product' },
      { href: '/products/import', label: 'Bulk Import' },
    ];
  }
  if (pathname.startsWith('/publish') || pathname.startsWith('/listings')) {
    return [
      { href: '/publish', label: 'Smart Publish' },
      { href: '/listings', label: 'Listings & History' },
    ];
  }
  if (pathname.startsWith('/branding') || pathname.startsWith('/settings')) {
    return [
      { href: '/branding', label: 'Company Branding' },
      { href: '/settings', label: 'Settings & Security' },
    ];
  }
  return null;
}

function MoreMenu({
  items,
  pathname,
  onNavigate,
  onClose,
  triggerRef,
}: {
  items: typeof PRIMARY_TABS;
  pathname: string;
  onNavigate: (href: string) => void;
  onClose: () => void;
  triggerRef: RefObject<HTMLElement | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        triggerRef.current?.focus();
      }
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !triggerRef.current?.contains(t)) onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [onClose, triggerRef]);

  return (
    <motion.div
      ref={ref}
      id="cb-more-menu"
      className="cb-float absolute right-0 top-[calc(100%+10px)] z-50 w-59 rounded-[20px] p-1.5"
      initial={{ opacity: 0, y: -6, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.14 } }}
      transition={{ duration: 0.28, ease: BACK }}
      style={{ transformOrigin: 'top right' }}
    >
      <ul className="m-0 grid list-none gap-0.5 p-0">
        {items.map((item) => {
          const on = pathname.startsWith(item.href);
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-current={on ? 'page' : undefined}
                onClick={() => {
                  onNavigate(item.href);
                  onClose();
                }}
                className={`flex h-10 w-full items-center gap-3 rounded-[14px] px-3 text-left text-[13.5px] font-semibold transition-colors ${on ? 'bg-(--cb-pill) text-(--cb-on-pill)' : 'hover:bg-(--cb-well)'
                  }`}
              >
                <item.icon size={17} aria-hidden="true" className={on ? '' : 'cb-muted'} />
                {item.label}
              </button>
            </li>
          );
        })}
      </ul>
    </motion.div>
  );
}

function MoreSheet({
  pathname,
  onNavigate,
  onLogout,
  onClose,
  triggerRef,
}: {
  pathname: string;
  onNavigate: (href: string) => void;
  onLogout: () => void;
  onClose: () => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => {
    onClose();
    triggerRef.current?.focus();
  }, [onClose, triggerRef]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    const mq = window.matchMedia('(min-width: 1024px)');
    const wide = () => {
      if (mq.matches) onClose();
    };
    document.addEventListener('keydown', onKey);
    mq.addEventListener('change', wide);
    return () => {
      document.removeEventListener('keydown', onKey);
      mq.removeEventListener('change', wide);
    };
  }, [close, onClose]);

  return (
    <>
      <motion.button
        type="button"
        tabIndex={-1}
        aria-label="Close navigation menu"
        onClick={close}
        className="fixed inset-0 z-44 cursor-default bg-[rgba(10,16,20,.32)] backdrop-blur-[2px] lg:hidden"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
      />
      <motion.div
        ref={ref}
        id="cb-more-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Workspace pages"
        className="cb-float cb-scroll fixed inset-x-3 bottom-[calc(max(12px,env(safe-area-inset-bottom))+68px)] z-45 mx-auto max-h-[calc(100dvh-110px)] max-w-97.5 overflow-y-auto rounded-3xl p-2.5 text-(--cb-text) lg:hidden"
        initial={{ opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.98, transition: { duration: 0.16 } }}
        transition={{ duration: 0.35, ease: BACK }}
        style={{ transformOrigin: 'bottom center' }}
      >
        <div className="flex items-center justify-between px-2.5 pb-1 pt-1">
          <p className="text-[15px] font-bold">Workspace</p>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="cb-muted grid h-9 w-9 place-items-center rounded-full hover:bg-(--cb-well) hover:text-(--cb-text)"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {PHONE_MORE_GROUPS.map((g) => (
          <nav key={g.id} aria-labelledby={`cb-more-${g.id}`} className="mt-1">
            <p
              id={`cb-more-${g.id}`}
              className="cb-faint px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.06em]"
            >
              {g.label}
            </p>
            <ul className="m-0 grid list-none gap-0.5 p-0">
              {g.items.map((item) => {
                const on =
                  item.href === '/products'
                    ? pathname === '/products'
                    : pathname === item.href ||
                    (item.href !== '/dashboard' && pathname.startsWith(item.href));
                return (
                  <li key={item.href}>
                    <button
                      type="button"
                      aria-current={on ? 'page' : undefined}
                      onClick={() => {
                        onNavigate(item.href);
                        close();
                      }}
                      className={`flex h-10 w-full items-center gap-3 rounded-[14px] px-3 text-left text-[14px] font-semibold transition-colors ${on
                        ? 'bg-(--cb-pill) text-(--cb-on-pill)'
                        : 'hover:bg-(--cb-well)'
                        }`}
                    >
                      <item.icon size={17} aria-hidden="true" className={on ? '' : 'cb-muted'} />
                      {item.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        ))}
        <div className="mt-2 border-t border-(--cb-line) pt-2">
          <button
            type="button"
            onClick={() => {
              close();
              onLogout();
            }}
            className="flex h-10 w-full items-center gap-3 rounded-[14px] px-3 text-left text-[14px] font-semibold text-(--cb-down) hover:bg-(--cb-down-soft)"
          >
            <LogOut size={17} aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </motion.div>
    </>
  );
}

export function UserShell({
  children,
  title,
  subtitle,
  unreadNotifications,
  brandingOverride,
}: {
  children: React.ReactNode;
  title: string;
  subtitle?: string;
  unreadNotifications?: number;
  brandingOverride?: Partial<BrandingState>;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const appName = process.env.NEXT_PUBLIC_APP_NAME || DEFAULT_BRAND_CONFIG.appName;
  const { theme, palette, toggleTheme } = useCorbelAppearance();

  const [bellOpen, setBellOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [cachedBranding, setCachedBranding] = useState<BrandingState>({
    primaryColorHex: DEFAULT_BRAND_CONFIG.primaryColorHex,
    secondaryColorHex: DEFAULT_BRAND_CONFIG.secondaryColorHex,
  });

  const {
    data: user,
    isLoading: loading,
    isError: authError,
    error: authErrorObj,
    refetch: refetchAuth,
  } = useQuery({
    queryKey: ['auth-me'],
    queryFn: () => apiFetch<UserProfileSummary>('/auth/me', { scope: 'user' }),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const isAuthRedirect =
    authError &&
    (!(authErrorObj instanceof ApiError) ||
      authErrorObj.status === 401 ||
      authErrorObj.status === 403);

  useEffect(() => {
    if (isAuthRedirect) {
      router.replace('/login');
    }
  }, [isAuthRedirect, router]);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    localFirstStore
      .getBrandingCache(user.id)
      .then((cached) => {
        if (cached && active) {
          setCachedBranding({
            companyName: cached.companyName,
            primaryColorHex: cached.primaryColorHex,
            secondaryColorHex: cached.secondaryColorHex,
            logoUrl: cached.logoDataUrl,
          });
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user?.id]);

  const { data: notificationsData } = useQuery({
    queryKey: ['shell-notifications'],
    queryFn: () =>
      apiFetch<{ items?: HeaderNotification[]; unreadCount: number }>('/notifications', {
        scope: 'user',
      }),
    enabled: Boolean(user),
    staleTime: 60_000,
  });

  const { data: dashboardSummary } = useQuery({
    queryKey: ['user-dashboard'],
    queryFn: () =>
      apiFetch<{ metrics?: { totalConnectedAccounts?: number } }>('/users/dashboard', {
        scope: 'user',
      }),
    enabled: Boolean(user),
    staleTime: 60_000,
  });

  const { data: brandingData } = useQuery({
    queryKey: ['branding'],
    queryFn: () =>
      apiFetch<{
        companyName?: string;
        primaryColorHex?: string;
        secondaryColorHex?: string;
        logoDataUrl?: string;
      }>('/branding', { scope: 'user' }),
    enabled: Boolean(user),
    staleTime: 5 * 60_000,
  });

  const fetchedUnread = notificationsData?.unreadCount ?? 0;
  const recentNotices = (notificationsData?.items ?? []).slice(0, 4);
  const connectedCount = dashboardSummary?.metrics?.totalConnectedAccounts ?? 0;
  const branding: BrandingState = {
    companyName: brandingData?.companyName || cachedBranding.companyName,
    primaryColorHex: brandingData?.primaryColorHex || cachedBranding.primaryColorHex,
    secondaryColorHex: brandingData?.secondaryColorHex || cachedBranding.secondaryColorHex,
    logoUrl: brandingData?.logoDataUrl || cachedBranding.logoUrl,
  };

  const tabsWrapRef = useRef<HTMLDivElement>(null);
  const moreTabRef = useRef<HTMLElement | null>(null);
  const sheetBtnRef = useRef<HTMLButtonElement | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const wideTabs = useMedia('(min-width: 1440px)');

  const closeMenu = useCallback(() => setMoreMenuOpen(false), []);
  const closeSheet = useCallback(() => setMoreSheetOpen(false), []);
  useEffect(() => {
    if (wideTabs) setMoreMenuOpen(false);
  }, [wideTabs]);

  useEffect(() => {
    if (!bellOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBellOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      if (!(e.target as HTMLElement).closest('[data-cb-bell]')) setBellOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [bellOpen]);

  async function handleLogout() {
    await apiFetch('/auth/logout', { method: 'POST', scope: 'user' }).catch(() => undefined);
    setAccessToken('user', null);
    queryClient.clear();
    router.push('/login');
  }

  async function handleMarkAllRead() {
    await apiFetch('/notifications/read-all', { method: 'POST', scope: 'user' }).catch(
      () => undefined,
    );
    queryClient.invalidateQueries({ queryKey: ['shell-notifications'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
    queryClient.invalidateQueries({ queryKey: ['user-dashboard'] });
  }

  const navigate = useCallback(
    (href: string) => {
      setBellOpen(false);
      setMoreMenuOpen(false);
      router.push(href);
    },
    [router],
  );

  const effectiveUnread =
    unreadNotifications !== undefined ? unreadNotifications : fetchedUnread;
  const effectivePrimary =
    brandingOverride?.primaryColorHex ||
    branding.primaryColorHex ||
    DEFAULT_BRAND_CONFIG.primaryColorHex;
  const effectiveSecondary =
    brandingOverride?.secondaryColorHex ||
    branding.secondaryColorHex ||
    DEFAULT_BRAND_CONFIG.secondaryColorHex;
  const effectiveBrandName = brandingOverride?.companyName || branding.companyName || appName;
  const effectiveLogo = brandingOverride?.logoUrl || branding.logoUrl;

  if (loading) {
    return (
      <div
        data-theme={theme}
        data-palette={palette}
        className="cb min-h-screen flex items-center justify-center text-sm"
      >
        <div className="cb-pane px-6 py-4 font-semibold">Loading Seller Workspace...</div>
      </div>
    );
  }

  if (!user) {
    if (authError && !isAuthRedirect) {
      return (
        <div
          data-theme={theme}
          data-palette={palette}
          className="cb min-h-screen flex items-center justify-center p-4 text-sm"
        >
          <div className="cb-pane max-w-md p-6 text-center space-y-3">
            <p className="font-bold">Unable to reach workspace API</p>
            <p className="cb-muted text-xs">
              {authErrorObj instanceof Error ? authErrorObj.message : 'Service temporarily unavailable.'}
            </p>
            <button type="button" onClick={() => refetchAuth()} className="cb-btn cb-btn-ink cb-btn-sm">
              Retry Connection
            </button>
          </div>
        </div>
      );
    }
    return null;
  }

  const curTab = resolvePrimaryTab(pathname);
  const shownTabs = wideTabs ? PRIMARY_TABS : PRIMARY_TABS.slice(0, 4);
  const overflowTabs = wideTabs ? [] : PRIMARY_TABS.slice(4);
  const curInMore = curTab !== null && overflowTabs.some((t) => t.id === curTab);
  const tabValue: PrimaryTabId | 'more' | null = curInMore ? 'more' : curTab;

  const tabItems: PillTabItem<PrimaryTabId | 'more'>[] = [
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
          attrs: {
            'aria-expanded': moreMenuOpen,
            'aria-controls': moreMenuOpen ? 'cb-more-menu' : undefined,
          },
        },
      ]
      : []),
  ];

  const subTabs = resolveSubTabs(pathname);
  const activeSubHref = subTabs
    ? subTabs.find((s) =>
      s.href === '/products' ? pathname === '/products' : pathname.startsWith(s.href),
    )?.href || subTabs[0]?.href
    : null;

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-theme={theme}
        data-palette={palette}
        className="cb relative isolate min-h-screen w-full min-w-0 overflow-x-clip lg:h-dvh lg:overflow-hidden"
        style={
          {
            '--brand-primary': effectivePrimary,
            '--brand-secondary': effectiveSecondary,
          } as React.CSSProperties
        }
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
          {/* Floating Dark Pill Dock (left edge on lg+, bottom floating pill on mobile/tablet) */}
          <div className="fixed inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 flex justify-center lg:absolute lg:inset-x-auto lg:bottom-0 lg:left-5 lg:top-0 lg:items-center">
            <motion.nav
              aria-label="Workspace and tools"
              data-cb-bell=""
              className="relative flex gap-1 rounded-full bg-(--cb-dock) p-1.5 text-(--cb-on-dock) shadow-[0_20px_40px_-18px_rgba(10,20,30,.5)] lg:flex-col lg:p-2 [.cb[data-theme=dark]_&]:shadow-[inset_0_0_0_1px_var(--cb-line),0_20px_40px_-18px_rgba(0,0,0,.6)] [.cb[data-theme=dark]_&]:backdrop-blur-[18px]"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, ease: EXPO }}
            >
              {/* Mobile primary shortcuts */}
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                aria-current={pathname === '/dashboard' ? 'page' : undefined}
                aria-label="Dashboard"
                className="cb-dock-btn lg:hidden"
              >
                <CorbelLogo className="h-4.5 w-4.5" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/products')}
                aria-current={pathname.startsWith('/products') ? 'page' : undefined}
                aria-label="Products"
                className="cb-dock-btn lg:hidden"
              >
                <Box size={18} aria-hidden="true" />
              </button>
              <span className="mx-1 my-2.5 w-px bg-white/15 lg:hidden" aria-hidden="true" />

              {/* Desktop quick-tool buttons */}
              <button
                type="button"
                onClick={() => navigate('/products/new')}
                aria-current={pathname === '/products/new' ? 'page' : undefined}
                aria-label="Add Product"
                className="cb-dock-btn max-lg:hidden"
              >
                <Plus size={18} aria-hidden="true" />
                <span className="cb-tipr">Add Product</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/products/import')}
                aria-current={pathname.startsWith('/products/import') ? 'page' : undefined}
                aria-label="Excel / CSV Import"
                className="cb-dock-btn max-lg:hidden"
              >
                <FileSpreadsheet size={18} aria-hidden="true" />
                <span className="cb-tipr">Bulk Import</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/branding')}
                aria-current={pathname.startsWith('/branding') ? 'page' : undefined}
                aria-label="Company Branding"
                className="cb-dock-btn max-lg:hidden"
              >
                <Palette size={18} aria-hidden="true" />
                <span className="cb-tipr">Branding</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/settings')}
                aria-current={pathname.startsWith('/settings') ? 'page' : undefined}
                aria-label="Settings"
                className="cb-dock-btn max-lg:hidden"
              >
                <Settings size={18} aria-hidden="true" />
                <span className="cb-tipr">Settings</span>
              </button>

              {/* Mobile More Sheet Trigger */}
              <button
                type="button"
                ref={sheetBtnRef}
                onClick={() => {
                  setBellOpen(false);
                  setMoreSheetOpen((o) => !o);
                }}
                aria-label="More pages"
                aria-expanded={moreSheetOpen}
                aria-haspopup="dialog"
                aria-controls={moreSheetOpen ? 'cb-more-sheet' : undefined}
                data-on={moreSheetOpen ? 'true' : undefined}
                className="cb-dock-btn lg:hidden"
              >
                <MoreHorizontal size={18} aria-hidden="true" />
              </button>

              <span
                className="mx-1 my-2.5 w-px bg-white/15 lg:mx-2.5 lg:my-1 lg:h-px lg:w-auto"
                aria-hidden="true"
              />

              {/* Notifications Popover Trigger */}
              <button
                type="button"
                onClick={() => setBellOpen((b) => !b)}
                aria-label="Notifications"
                aria-expanded={bellOpen}
                aria-haspopup="dialog"
                className="cb-dock-btn"
              >
                <Bell size={18} aria-hidden="true" />
                {effectiveUnread > 0 && (
                  <span
                    className="absolute right-2.5 top-2.25 h-2 w-2 rounded-full bg-(--cb-down) shadow-[0_0_0_2px_var(--cb-dock)]"
                    aria-hidden="true"
                  />
                )}
                <span className="cb-tipr">
                  Notifications{effectiveUnread > 0 ? ` (${effectiveUnread})` : ''}
                </span>
              </button>

              {/* Light / Dark Theme View Transition */}
              <button
                type="button"
                onClick={(e) => toggleTheme(e.currentTarget)}
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                className="cb-dock-btn"
              >
                {theme === 'dark' ? (
                  <Sun size={18} aria-hidden="true" />
                ) : (
                  <Moon size={18} aria-hidden="true" />
                )}
                <span className="cb-tipr">
                  {theme === 'dark' ? 'Light theme' : 'Dark theme'}
                </span>
              </button>

              {/* Sign Out */}
              <button
                type="button"
                onClick={handleLogout}
                aria-label="Sign Out"
                className="cb-dock-btn max-lg:hidden"
              >
                <LogOut size={18} aria-hidden="true" />
                <span className="cb-tipr">Sign Out</span>
              </button>

              {/* Live Notifications Popover */}
              <AnimatePresence>
                {bellOpen && (
                  <div className="absolute bottom-[calc(100%+10px)] left-1/2 w-[min(360px,calc(100vw-24px))] -translate-x-1/2 lg:bottom-auto lg:left-[calc(100%+14px)] lg:top-1/2 lg:translate-x-0 lg:-translate-y-1/2">
                    <motion.div
                      role="dialog"
                      aria-label="Notifications"
                      className="cb-float overflow-hidden rounded-[22px] text-(--cb-text)"
                      initial={{ opacity: 0, scale: 0.95, y: 8 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.97, y: 4, transition: { duration: 0.15 } }}
                      transition={{ duration: 0.3, ease: BACK }}
                    >
                      <div className="flex items-center justify-between border-b border-(--cb-line) px-4 py-3.5">
                        <b className="text-sm font-bold">Notifications</b>
                        <div className="flex items-center gap-3">
                          {effectiveUnread > 0 && (
                            <button
                              type="button"
                              className="text-[12px] font-semibold text-(--cb-primary-ink) hover:underline"
                              onClick={handleMarkAllRead}
                            >
                              Mark all read
                            </button>
                          )}
                          <Link
                            href="/notifications"
                            onClick={() => setBellOpen(false)}
                            className="text-[12px] font-semibold cb-muted hover:underline"
                          >
                            View all
                          </Link>
                        </div>
                      </div>
                      {recentNotices.length ? (
                        <ul className="m-0 list-none p-0">
                          {recentNotices.map((n) => (
                            <li
                              key={n.id}
                              className={`flex gap-3 border-b border-(--cb-line) px-4 py-3 last:border-b-0 ${!n.isRead
                                ? 'bg-[color-mix(in_srgb,var(--cb-primary-soft)_55%,transparent)]'
                                : ''
                                }`}
                            >
                              <span className="cb-well grid h-8 w-8 flex-none place-items-center rounded-full text-(--cb-primary)">
                                <Bell size={15} aria-hidden="true" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <p className="text-[13px] font-semibold truncate">{n.title}</p>
                                <p className="cb-muted text-xs line-clamp-2">{n.body}</p>
                                <small className="cb-faint text-[11px]">
                                  {new Date(n.createdAt).toLocaleString()}
                                </small>
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="cb-faint px-4 py-6 text-center text-xs">
                          No notifications right now.
                        </p>
                      )}
                    </motion.div>
                  </div>
                )}
              </AnimatePresence>
            </motion.nav>
          </div>

          {/* Floating Top Header Bar */}
          <motion.header
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3.5 px-4 pb-3 pt-4 sm:px-6 lg:grid-cols-[auto_1fr_auto] lg:gap-5 lg:pb-4 lg:pl-26 lg:pr-7 lg:pt-5"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: EXPO }}
          >
            <Link
              href="/dashboard"
              className="inline-flex min-w-0 items-center gap-2.5 rounded-[14px] text-left"
              aria-label={`${effectiveBrandName}: dashboard`}
            >
              {effectiveLogo ? (
                <img
                  src={effectiveLogo}
                  alt="Brand Logo"
                  className="h-10 w-10 flex-none rounded-[13px] object-cover bg-white shadow-sm"
                />
              ) : (
                <span className="grid h-10 w-10 flex-none place-items-center rounded-[13px] bg-(--cb-pill) text-(--cb-on-pill)">
                  <CorbelLogo className="h-5 w-5" />
                </span>
              )}
              <span className="grid min-w-0 leading-[1.2]">
                <b className="truncate text-[17px] font-bold tracking-[-0.02em] max-md:text-[15px]">
                  {effectiveBrandName}
                </b>
                <small className="cb-muted whitespace-nowrap text-xs max-xl:hidden">
                  Multi-marketplace seller workspace
                </small>
              </span>
            </Link>

            <div ref={tabsWrapRef} className="relative hidden min-w-0 justify-self-center lg:block">
              <CorbelPillTabs<PrimaryTabId | 'more'>
                variant="ink"
                label="Primary"
                value={tabValue}
                onSelect={(v) => {
                  if (v !== 'more') {
                    const target = PRIMARY_TABS.find((t) => t.id === v);
                    if (target) navigate(target.href);
                    return;
                  }
                  moreTabRef.current =
                    tabsWrapRef.current?.querySelector<HTMLElement>('[data-tab="more"]') ?? null;
                  setMoreMenuOpen((o) => !o);
                }}
                items={tabItems}
              />
              <AnimatePresence>
                {moreMenuOpen && overflowTabs.length > 0 && (
                  <MoreMenu
                    items={overflowTabs}
                    pathname={pathname}
                    onNavigate={navigate}
                    onClose={closeMenu}
                    triggerRef={moreTabRef}
                  />
                )}
              </AnimatePresence>
            </div>

            <div className="flex items-center gap-2.5 justify-self-end">
              <Link
                href="/notifications"
                className="relative grid h-10 w-10 place-items-center rounded-full bg-(--cb-glass-2) shadow-[inset_0_0_0_1px_var(--cb-rim)] hover:bg-(--cb-glass-3)"
                aria-label="Notifications"
              >
                <Bell size={16} aria-hidden="true" />
                {effectiveUnread > 0 && (
                  <span
                    className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold text-white"
                    style={{ backgroundColor: effectivePrimary }}
                  >
                    {effectiveUnread}
                  </span>
                )}
              </Link>

              <Link
                href="/products/new"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-white shadow-sm"
                style={{ backgroundColor: effectivePrimary }}
              >
                + Add Product
              </Link>

              <Link
                href="/settings"
                className="grid h-10 w-10 place-items-center rounded-full bg-(--cb-glass-2) p-0.5 shadow-[inset_0_0_0_1px_var(--cb-rim)]"
                title={`${user.fullName} (${user.email})`}
                aria-label={`Signed in as ${user.fullName}`}
              >
                <CorbelAvatar initials={initialsOf(user.fullName)} size={34} />
              </Link>
            </div>
          </motion.header>

          {/* Main Workspace Content Area */}
          <main
            ref={mainRef}
            className="cb-scroll min-w-0 flex-1 px-4 pb-27.5 sm:px-6 lg:overflow-y-auto lg:pb-10 lg:pl-26 lg:pr-7"
          >
            {/* Corbel Page Title + Sub-page PillTabs + Connected Status Pill */}
            <div className="mb-5 flex min-h-11 flex-wrap items-center gap-x-[clamp(16px,2vw,32px)] gap-y-2.5">
              <div className="min-w-0">
                <CorbelRiseTitle key={pathname} text={title} />
                {subtitle && <p className="cb-muted mt-1 text-xs sm:text-[13px]">{subtitle}</p>}
              </div>

              {subTabs && (
                <div className="min-w-0 max-w-full">
                  <CorbelPillTabs<string>
                    variant="glass"
                    label="In this section"
                    value={activeSubHref || null}
                    onSelect={(href) => navigate(href)}
                    items={subTabs.map((s) => ({ id: s.href, label: s.label }))}
                  />
                </div>
              )}

              <Link
                href="/seller-accounts"
                className="ml-auto inline-flex h-8.5 items-center gap-1.75 rounded-full bg-(--cb-mint) pl-3 pr-3.25 text-[13px] font-semibold text-[#14202a] [.cb[data-palette=mono][data-theme=dark]_&]:bg-(--cb-glass-2) [.cb[data-palette=mono][data-theme=dark]_&]:text-(--cb-text) [.cb[data-palette=mono]:not([data-theme=dark])_&]:shadow-[inset_0_0_0_1px_var(--cb-line)]"
                title="Connected marketplace seller accounts"
              >
                <span className="cb-ping relative h-1.75 w-1.75 rounded-full bg-current" aria-hidden="true" />
                <CorbelOdometer value={connectedCount} />
                <span className="font-medium max-sm:hidden">
                  {connectedCount === 1 ? 'store connected' : 'stores connected'}
                </span>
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

        <AnimatePresence>
          {moreSheetOpen && (
            <MoreSheet
              pathname={pathname}
              onNavigate={navigate}
              onLogout={handleLogout}
              onClose={closeSheet}
              triggerRef={sheetBtnRef}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
