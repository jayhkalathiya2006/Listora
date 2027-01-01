'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery } from '@tanstack/react-query';
import { motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileSpreadsheet,
  HeadphonesIcon,
  Layers,
  Mail,
  Menu,
  Palette,
  Send,
  ShieldCheck,
  Store,
  X,
  Zap,
} from 'lucide-react';
import { DEFAULT_BRAND_CONFIG } from '@listing/shared';
import { apiFetch } from '@/lib/api-client';
import {
  CorbelLogo,
  CorbelThemeButton,
  EXPO,
  useCorbelAppearance,
} from '@/components/ui/corbel-ui';

const FEATURES = [
  {
    icon: Layers,
    title: 'Single Product Source',
    desc: 'Create each product record once with variants, images, SKUs, and pricing, then reuse it across all connected stores.',
  },
  {
    icon: FileSpreadsheet,
    title: 'Excel & CSV Bulk Upload',
    desc: 'Download standardized templates, map spreadsheet columns interactively, preview rows, and inspect clear validation error reports.',
  },
  {
    icon: Store,
    title: 'Unlimited Account Connections',
    desc: 'Connect multiple seller accounts on the same marketplace or across Amazon, Flipkart, Meesho, and Shopify without fixed limits.',
  },
  {
    icon: ShieldCheck,
    title: 'Smart Validation & Mapping',
    desc: 'Detect missing marketplace fields, HSN/GST specs, and category rules before publishing to minimize costly listing rejections.',
  },
  {
    icon: Palette,
    title: 'Dynamic Workspace Branding',
    desc: 'Upload your company logo to auto-detect brand colors or customize HEX themes—strictly isolated to your own seller dashboard.',
  },
  {
    icon: Clock,
    title: '72-Hour History Hygiene',
    desc: 'Platform listing history logs auto-clean after 72 hours for privacy while keeping your live marketplace listings completely untouched.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    tone: 'cb-sky',
    title: 'Connect Seller Accounts',
    desc: 'Link multiple Amazon, Flipkart, Meesho, or Shopify accounts via encrypted server-side credential storage.',
  },
  {
    step: '02',
    tone: 'cb-mint',
    title: 'Add or Import Products',
    desc: 'Enter items manually with size/color variants or import hundreds of SKUs via Excel and CSV templates.',
  },
  {
    step: '03',
    tone: 'cb-lemon',
    title: 'Validate & Map Fields',
    desc: 'Review marketplace-specific category schemas, preview mapped payloads, and fix missing attributes upfront.',
  },
  {
    step: '04',
    tone: 'cb-coral',
    title: 'Publish & Track Status',
    desc: 'Launch multi-account bulk publishing in one click, monitor live progress, and retry any failed listings.',
  },
];

const MARKETPLACES = [
  {
    name: 'Amazon Seller Central',
    badge: 'SP-API Ready',
    desc: 'Supports multi-account SP-API connections, product type definitions, and variation themes.',
  },
  {
    name: 'Flipkart Seller Hub',
    badge: 'Seller API v3',
    desc: 'Vertical-level attribute validation including HSN codes, GST slabs, and brand checks.',
  },
  {
    name: 'Meesho Supplier Panel',
    badge: 'Partner Adapter',
    desc: 'Structured supplier catalog mapping with net weight, GST, and partner-gated API support.',
  },
  {
    name: 'Shopify Storefront',
    badge: 'Admin GraphQL',
    desc: 'Multi-store OAuth connections with GraphQL product creation, media staging, and variants.',
  },
];

const FAQS = [
  {
    q: 'Can I connect more than one seller account from the same marketplace?',
    a: 'Yes. You can connect multiple seller accounts per marketplace (for example, two Amazon stores and multiple Shopify storefronts) as well as accounts across different marketplaces without a fixed initial limit.',
  },
  {
    q: 'Does the 72-hour automatic cleanup delete my live marketplace listings?',
    a: 'No. The 72-hour cleanup removes only temporary listing history and payload logs inside our platform. Your live listings on Amazon, Flipkart, Meesho, or Shopify are never deleted or modified by cleanup.',
  },
  {
    q: 'How are my seller API tokens and product drafts protected?',
    a: 'Marketplace tokens and credentials are never saved in browser local storage—they are encrypted server-side with AES-256-GCM. Local working drafts and uploaded spreadsheet previews can be cached safely in your browser IndexedDB.',
  },
  {
    q: 'What happens if a bulk publish partially fails on one marketplace?',
    a: 'Each product-to-account target is tracked independently. Successful listings show Published immediately while failed targets display the exact error reason so you can fix the missing field and retry.',
  },
];

export function LandingPageClient() {
  const defaultAppName = process.env.NEXT_PUBLIC_APP_NAME || DEFAULT_BRAND_CONFIG.appName;
  const { theme, palette } = useCorbelAppearance();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [contactSent, setContactSent] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');

  const { data: landingData } = useQuery({
    queryKey: ['public-landing-data'],
    queryFn: () =>
      apiFetch<{
        appName: string;
        marketplaces: Array<{
          code: string;
          displayName: string;
          apiAvailabilityStatus: string;
        }>;
        plans: Array<{
          id: string;
          code: string;
          name: string;
          description: string | null;
          priceAmount: number;
          currency: string;
          billingCycle: string;
          isFreePlan: boolean;
        }>;
      }>('/public/landing-data', { scope: 'public' }),
  });

  const contactMutation = useMutation({
    mutationFn: () =>
      apiFetch('/public/contact', {
        method: 'POST',
        scope: 'public',
        body: JSON.stringify({
          name: contactName,
          email: contactEmail,
          message: contactMessage,
        }),
      }),
    onSuccess: () => {
      setContactSent(true);
      setContactName('');
      setContactEmail('');
      setContactMessage('');
    },
  });

  const appName = landingData?.appName || defaultAppName;
  const dynamicMarketplaces = landingData?.marketplaces?.length
    ? landingData.marketplaces.map((m) => {
        const staticMeta = MARKETPLACES.find((x) =>
          x.name.toUpperCase().includes(m.code),
        );
        return {
          name: m.displayName,
          badge: m.apiAvailabilityStatus.replace(/_/g, ' '),
          desc: staticMeta?.desc || `Official ${m.displayName} integration.`,
        };
      })
    : MARKETPLACES;

  return (
    <div
      data-theme={theme}
      data-palette={palette}
      className="cb relative isolate min-h-screen overflow-x-clip"
    >
      <div className="cb-mesh pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>

      {/* Floating Glass Header */}
      <header className="sticky top-3 z-40 px-4 pt-3 sm:px-6 lg:px-8">
        <div className="cb-pane mx-auto flex max-w-7xl items-center justify-between rounded-full px-4 py-2.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-(--cb-pill) text-(--cb-on-pill)">
              <CorbelLogo className="h-4.5 w-4.5" />
            </span>
            <span className="text-lg font-bold tracking-tight">{appName}</span>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-semibold cb-muted md:flex">
            <a href="#features" className="hover:text-(--cb-text) transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-(--cb-text) transition-colors">
              How It Works
            </a>
            <a href="#marketplaces" className="hover:text-(--cb-text) transition-colors">
              Marketplaces
            </a>
            <a href="#pricing" className="hover:text-(--cb-text) transition-colors">
              Pricing
            </a>
            <a href="#faq" className="hover:text-(--cb-text) transition-colors">
              FAQ
            </a>
            <a href="#contact" className="hover:text-(--cb-text) transition-colors">
              Contact
            </a>
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <CorbelThemeButton />
            <Link href="/login" className="cb-btn cb-btn-sm">
              Sign In
            </Link>
            <Link href="/signup" className="cb-btn cb-btn-ink cb-btn-sm">
              Get Started <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <CorbelThemeButton className="h-9 w-9" />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="grid h-9 w-9 place-items-center rounded-full bg-(--cb-glass-2) shadow-[inset_0_0_0_1px_var(--cb-rim)]"
              aria-label="Toggle navigation"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="cb-float mx-auto mt-2 max-w-7xl rounded-2xl p-4 md:hidden">
            <div className="flex flex-col space-y-3 text-sm font-semibold">
              <a href="#features" onClick={() => setMobileMenuOpen(false)}>
                Features
              </a>
              <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)}>
                How It Works
              </a>
              <a href="#marketplaces" onClick={() => setMobileMenuOpen(false)}>
                Marketplaces
              </a>
              <a href="#pricing" onClick={() => setMobileMenuOpen(false)}>
                Pricing
              </a>
              <a href="#faq" onClick={() => setMobileMenuOpen(false)}>
                FAQ
              </a>
              <a href="#contact" onClick={() => setMobileMenuOpen(false)}>
                Contact
              </a>
              <div className="flex gap-2 pt-2 border-t border-(--cb-line)">
                <Link href="/login" className="cb-btn flex-1">
                  Sign In
                </Link>
                <Link href="/signup" className="cb-btn cb-btn-ink flex-1">
                  Sign Up
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="py-14 sm:py-22">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-8">
          <motion.div
            className="lg:col-span-7 space-y-6"
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: EXPO }}
          >
            <div className="inline-flex items-center gap-2 rounded-full bg-(--cb-primary-soft) px-3.5 py-1.5 text-xs font-bold text-(--cb-primary-ink)">
              <Zap className="h-3.5 w-3.5" />
              Multi-Marketplace Listing &amp; Seller Control Center
            </div>
            <h1 className="text-4xl font-bold tracking-tight sm:text-5xl lg:text-[3.25rem] lg:leading-[1.1]">
              Create Product Info Once. Publish Everywhere in One Click.
            </h1>
            <p className="cb-muted max-w-2xl text-lg leading-relaxed">
              Stop logging into every seller portal separately to re-enter titles, SKUs, prices, and stock.
              Manage manual entries or bulk Excel/CSV imports, validate marketplace rules, and publish across
              Amazon, Flipkart, Meesho, and Shopify from a single workspace.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link href="/signup" className="cb-btn cb-btn-ink px-6 h-11 text-sm">
                Create Free Account <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/login" className="cb-btn px-6 h-11 text-sm">
                Seller Sign In
              </Link>
            </div>
            <div className="flex flex-wrap gap-5 pt-2 text-sm cb-muted">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-(--cb-up)" /> No fixed account limits initially
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-(--cb-up)" /> Smart pre-publish validation
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-(--cb-up)" /> 72h clean history lifecycle
              </span>
            </div>
          </motion.div>

          <motion.div
            className="lg:col-span-5"
            initial={{ opacity: 0, y: 24, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.75, ease: EXPO, delay: 0.1 }}
          >
            <div className="cb-pane p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-(--cb-line) pb-4">
                <div>
                  <p className="cb-faint text-xs font-bold uppercase tracking-wider">
                    Live Publish Preview
                  </p>
                  <p className="text-base font-bold mt-0.5">Cotton Oxford Shirt — SKU #OX-204</p>
                </div>
                <span className="rounded-full bg-(--cb-up-soft) px-3 py-1 text-xs font-bold text-(--cb-up)">
                  Validated
                </span>
              </div>
              <div className="space-y-2.5">
                {[
                  { store: 'Amazon India (Store #1)', status: 'Published', cls: 'bg-(--cb-up-soft) text-(--cb-up)' },
                  { store: 'Flipkart Seller Hub', status: 'Published', cls: 'bg-(--cb-up-soft) text-(--cb-up)' },
                  { store: 'Shopify Flagship Store', status: 'Published', cls: 'bg-(--cb-up-soft) text-(--cb-up)' },
                  { store: 'Meesho Supplier Account', status: 'Pending Sync', cls: 'bg-(--cb-warn-soft) text-(--cb-warn)' },
                ].map((row) => (
                  <div
                    key={row.store}
                    className="cb-well flex items-center justify-between rounded-2xl px-4 py-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <Store className="h-4 w-4 text-(--cb-primary)" />
                      <span className="text-sm font-semibold">{row.store}</span>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${row.cls}`}>
                      {row.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-(--cb-primary)">
              Platform Capabilities
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight">
              Everything You Need to List Faster &amp; Reduce Rejections
            </h2>
            <p className="cb-muted mt-3">
              Built for solo sellers and multi-store teams operating across marketplaces simultaneously.
            </p>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="cb-pane p-6 transition-transform hover:-translate-y-0.5"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-(--cb-primary-soft) text-(--cb-primary-ink)">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold">{f.title}</h3>
                  <p className="cb-muted mt-2 text-sm leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-bold uppercase tracking-wider text-(--cb-primary)">
              How It Works
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight">
              From Spreadsheet or Form to Live Listings in 4 Steps
            </h2>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((s) => (
              <div key={s.step} className={`cb-tile ${s.tone} p-6 shadow-sm`}>
                <span className="cb-muted text-xs font-extrabold tracking-widest">
                  STEP {s.step}
                </span>
                <h3 className="mt-2 text-lg font-bold">{s.title}</h3>
                <p className="cb-muted mt-2 text-sm leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Supported Marketplaces */}
      <section id="marketplaces" className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-(--cb-primary)">
              Supported Marketplaces
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight">
              Connect Multiple Seller Accounts Across Leading Channels
            </h2>
            <p className="cb-muted mt-3">
              Extensible marketplace connector architecture designed around official OAuth and listing APIs.
            </p>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {dynamicMarketplaces.map((mp) => (
              <div key={mp.name} className="cb-pane p-6">
                <span className="inline-block rounded-full bg-(--cb-primary-soft) px-2.5 py-0.5 text-xs font-bold text-(--cb-primary-ink)">
                  {mp.badge}
                </span>
                <h3 className="mt-4 text-lg font-bold">{mp.name}</h3>
                <p className="cb-muted mt-2 text-sm leading-relaxed">{mp.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-(--cb-primary)">
                Seller Benefits &amp; Plans
              </p>
              <h2 className="text-3xl font-bold tracking-tight">
                Start Free with Full Multi-Account Flexibility
              </h2>
              <p className="cb-muted leading-relaxed">
                During the initial release, sellers can connect multiple marketplace accounts without a fixed account cap.
                Future paid plans and tier limits can be enabled seamlessly as your business scales.
              </p>
              <ul className="space-y-2.5 pt-2 text-sm">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-(--cb-up)" /> Save hours of duplicate manual catalog entry
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-(--cb-up)" /> Catch missing HSN/brand/category fields early
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-(--cb-up)" /> Built-in support tickets &amp; 28-hour refund review policy
                </li>
              </ul>
            </div>

            <div className="lg:col-span-7 grid gap-5 sm:grid-cols-2">
              {(landingData?.plans?.length
                ? landingData.plans
                : [
                    {
                      id: 'free-fallback',
                      code: 'FREE',
                      name: 'Free Starter Plan',
                      description:
                        'Default starter access with multi-marketplace connection and catalog tools.',
                      priceAmount: 0,
                      currency: 'INR',
                      billingCycle: 'FREE',
                      isFreePlan: true,
                    },
                  ]
              ).map((plan) => (
                <div
                  key={plan.id}
                  className={plan.isFreePlan ? 'cb-ocean p-6 flex flex-col justify-between' : 'cb-pane p-6 flex flex-col justify-between'}
                >
                  <div>
                    <span className="inline-block rounded-full bg-(--cb-well) px-3 py-1 text-xs font-bold">
                      {plan.billingCycle}
                    </span>
                    <h3 className="mt-4 text-xl font-bold">{plan.name}</h3>
                    <p className="mt-2 text-3xl font-extrabold">
                      {plan.currency} {plan.priceAmount.toFixed(0)}
                    </p>
                    <p className="cb-muted mt-2 text-xs">
                      {plan.description || 'Multi-platform listing & seller management access.'}
                    </p>
                  </div>
                  <Link href="/signup" className="cb-btn cb-btn-ink mt-6 w-full">
                    {plan.isFreePlan ? 'Start Free Now' : 'Get Started'}
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-(--cb-primary)">FAQ</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight">Frequently Asked Questions</h2>
          </div>
          <div className="mt-10 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="cb-pane overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between px-5 py-4 text-left font-bold"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-5 w-5 cb-muted transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="cb-muted px-5 pb-4 text-sm leading-relaxed">{item.a}</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="cb-ocean grid gap-10 p-6 sm:p-10 lg:grid-cols-2">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
                <HeadphonesIcon className="h-3.5 w-3.5" /> Seller Support &amp; Inquiries
              </div>
              <h2 className="text-3xl font-bold">Need Help Onboarding Your Seller Accounts?</h2>
              <p className="cb-muted leading-relaxed">
                Have questions about bulk CSV templates, marketplace API approvals, or custom branding?
                Reach out or sign in to create a ticket directly in the Support Center.
              </p>
              <div className="flex items-center gap-3 pt-2 text-sm">
                <Mail className="h-4 w-4" />
                <span>support@listora.local</span>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                contactMutation.mutate();
              }}
              className="rounded-2xl bg-black/20 p-6 space-y-4 backdrop-blur-md"
            >
              {contactSent ? (
                <div className="py-8 text-center space-y-2">
                  <CheckCircle2 className="h-10 w-10 text-(--cb-up) mx-auto" />
                  <p className="font-bold text-lg">Inquiry Received</p>
                  <p className="cb-muted text-sm">
                    For account-specific assistance, please sign in and open a support ticket.
                  </p>
                </div>
              ) : (
                <>
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <input
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Your Name"
                      className="cb-input"
                    />
                    <input
                      required
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="Business Email"
                      className="cb-input"
                    />
                  </div>
                  <textarea
                    required
                    minLength={5}
                    rows={3}
                    value={contactMessage}
                    onChange={(e) => setContactMessage(e.target.value)}
                    placeholder="Tell us which marketplaces you sell on and how we can help..."
                    className="cb-input py-2.5 h-auto min-h-24"
                  />
                  {contactMutation.isError && (
                    <p className="rounded-xl bg-(--cb-down-soft) px-3.5 py-2 text-xs font-semibold text-(--cb-down)">
                      {contactMutation.error instanceof Error
                        ? contactMutation.error.message
                        : 'Unable to send inquiry. Please verify your inputs and try again.'}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={contactMutation.isPending}
                    className="cb-btn cb-btn-ink w-full disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" /> {contactMutation.isPending ? 'Sending...' : 'Send Inquiry'}
                  </button>
                </>
              )}
            </form>
          </div>
        </div>
      </section>

      <footer className="border-t border-(--cb-line) py-8 text-center text-xs cb-muted">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} {appName}. Online Seller Listing Platform.</p>
          <div className="flex items-center gap-5 font-semibold">
            <Link href="/login" className="hover:underline">
              Seller Login
            </Link>
            <Link href="/signup" className="hover:underline">
              Create Account
            </Link>
            <Link href="/admin/login" className="hover:underline">
              Admin Portal
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
