'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight, Menu, X } from 'lucide-react';
import { DEFAULT_BRAND_CONFIG } from '@listing/shared';
import {
  CorbelLogo,
  CorbelThemeButton,
  useCorbelAppearance,
} from '@/components/ui/corbel-ui';

const NAV_LINKS = [
  { href: '/#features', label: 'Features' },
  { href: '/#how-it-works', label: 'How It Works' },
  { href: '/marketplaces', label: 'Marketplaces' },
  { href: '/#pricing', label: 'Pricing' },
  { href: '/#faq', label: 'FAQ' },
  { href: '/#contact', label: 'Contact' },
];

export function PublicShellFrame({
  children,
  homeAnchors = false,
}: {
  children: ReactNode;
  homeAnchors?: boolean;
}) {
  const appName = process.env.NEXT_PUBLIC_APP_NAME || DEFAULT_BRAND_CONFIG.appName;
  const { theme, palette } = useCorbelAppearance();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = homeAnchors
    ? NAV_LINKS.map((item) =>
        item.href === '/marketplaces'
          ? { href: '#marketplaces', label: item.label }
          : { href: item.href.replace('/#', '#'), label: item.label },
      )
    : NAV_LINKS;

  return (
    <div
      data-theme={theme}
      data-palette={palette}
      className="cb relative isolate flex min-h-screen flex-col overflow-x-clip"
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-(--cb-pill) focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-(--cb-on-pill)"
      >
        Skip to main content
      </a>

      <div className="cb-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>

      {/* Floating Glass Header */}
      <header className="sticky top-3 z-40 px-4 pt-3 sm:px-6 lg:px-8">
        <div className="cb-pane mx-auto flex max-w-7xl items-center justify-between rounded-full px-4 py-2.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5" aria-label={`${appName} home`}>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-(--cb-pill) text-(--cb-on-pill)">
              <CorbelLogo className="h-4.5 w-4.5" />
            </span>
            <span className="text-lg font-bold tracking-tight">{appName}</span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-6 text-sm font-semibold cb-muted md:flex">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="hover:text-(--cb-text) transition-colors"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <CorbelThemeButton />
            <Link href="/login" className="cb-btn cb-btn-sm">
              Sign In
            </Link>
            <Link href="/signup" className="cb-btn cb-btn-ink cb-btn-sm">
              Get Started <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <CorbelThemeButton className="h-9 w-9" />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="grid h-9 w-9 place-items-center rounded-full bg-(--cb-glass-2) shadow-[inset_0_0_0_1px_var(--cb-rim)]"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="cb-float mx-auto mt-2 max-w-7xl rounded-2xl p-4 md:hidden"
          >
            <div className="flex flex-col space-y-3 text-sm font-semibold">
              {navItems.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {item.label}
                </Link>
              ))}
              <div className="flex gap-2 pt-2 border-t border-(--cb-line)">
                <Link href="/login" className="cb-btn flex-1">
                  Sign In
                </Link>
                <Link href="/signup" className="cb-btn cb-btn-ink flex-1">
                  Sign Up
                </Link>
              </div>
            </div>
          </nav>
        )}
      </header>

      <main id="main-content" className="flex-1">
        {children}
      </main>

      <footer className="border-t border-(--cb-line) py-10 text-xs cb-muted">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 px-4 sm:flex-row sm:px-6 lg:px-8">
          <div className="text-center sm:text-left">
            <p className="font-semibold text-(--cb-text)">
              © {new Date().getFullYear()} {appName}. Online Seller Management &amp; Multi-Marketplace Listing Platform.
            </p>
            <p className="mt-1 cb-faint">
              Amazon Seller Central, Flipkart Seller Hub, Meesho Supplier Panel &amp; Shopify Storefront catalog operations.
            </p>
          </div>
          <nav aria-label="Footer navigation" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-semibold">
            <Link href="/features" className="hover:underline">
              Features
            </Link>
            <Link href="/marketplaces" className="hover:underline">
              Marketplaces
            </Link>
            <Link href="/privacy-policy" className="hover:underline">
              Privacy Policy
            </Link>
            <Link href="/terms-of-service" className="hover:underline">
              Terms of Service
            </Link>
            <Link href="/login" className="hover:underline">
              Seller Login
            </Link>
            <Link href="/signup" className="hover:underline">
              Create Account
            </Link>
            <Link href="/admin/login" rel="nofollow" className="hover:underline">
              Admin Portal
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
