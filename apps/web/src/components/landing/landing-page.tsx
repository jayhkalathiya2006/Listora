import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileSpreadsheet,
  HeadphonesIcon,
  Layers,
  Palette,
  ShieldCheck,
  Store,
  Zap,
} from 'lucide-react';
import {
  HOME_FAQS,
  HOME_FEATURES,
  WORKFLOW_STEPS,
} from '@/lib/marketing-data';
import {
  DynamicMarketplacesGrid,
  DynamicPlansGrid,
  PublicContactForm,
} from './landing-interactive';
import { PublicShellFrame } from './public-shell';

const FEATURE_ICONS = {
  layers: Layers,
  spreadsheet: FileSpreadsheet,
  store: Store,
  shield: ShieldCheck,
  palette: Palette,
  clock: Clock,
};

export function HomeLandingContent() {
  return (
    <PublicShellFrame homeAnchors>
      {/* Hero Section */}
      <section aria-labelledby="hero-heading" className="py-14 sm:py-22">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-8">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-(--cb-primary-soft) px-3.5 py-1.5 text-xs font-bold text-(--cb-primary-ink)">
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              Online Seller Management Platform &amp; Multi-Marketplace Listing Software
            </div>
            <h1
              id="hero-heading"
              className="text-4xl font-bold tracking-tight sm:text-5xl lg:text-[3.25rem] lg:leading-[1.1]"
            >
              Manage All Your Marketplace Product Listings in One Place.
            </h1>
            <p className="cb-muted max-w-2xl text-lg leading-relaxed">
              Manage Amazon, Flipkart, Meesho, and Shopify product listings from one unified dashboard.
              Import catalogs using Excel or CSV spreadsheets, validate category requirements upfront,
              and streamline multi-channel ecommerce management with Listora.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link href="/signup" className="cb-btn cb-btn-ink px-6 h-11 text-sm">
                Create Free Account <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link href="/login" className="cb-btn px-6 h-11 text-sm">
                Seller Sign In
              </Link>
            </div>
            <ul className="flex flex-wrap gap-5 pt-2 text-sm cb-muted">
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-(--cb-up)" aria-hidden="true" />
                <span>Multi-account seller connections</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-(--cb-up)" aria-hidden="true" />
                <span>Excel &amp; CSV bulk product upload</span>
              </li>
              <li className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-(--cb-up)" aria-hidden="true" />
                <span>Pre-publish schema validation</span>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-5">
            <div className="cb-pane p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-(--cb-line) pb-4">
                <div>
                  <p className="cb-faint text-xs font-bold uppercase tracking-wider">
                    Multi-Channel Listing Preview
                  </p>
                  <p className="text-base font-bold mt-0.5">Cotton Oxford Shirt — SKU #OX-204</p>
                </div>
                <span className="rounded-full bg-(--cb-up-soft) px-3 py-1 text-xs font-bold text-(--cb-up)">
                  Validated
                </span>
              </div>
              <div className="space-y-2.5">
                {[
                  { store: 'Amazon Seller Central (SP-API)', status: 'Validated', cls: 'bg-(--cb-up-soft) text-(--cb-up)' },
                  { store: 'Flipkart Seller Hub (HSN & GST)', status: 'Validated', cls: 'bg-(--cb-up-soft) text-(--cb-up)' },
                  { store: 'Shopify Storefront (GraphQL)', status: 'Published', cls: 'bg-(--cb-up-soft) text-(--cb-up)' },
                  { store: 'Meesho Supplier Panel', status: 'Partner Sandbox', cls: 'bg-(--cb-warn-soft) text-(--cb-warn)' },
                ].map((row) => (
                  <div
                    key={row.store}
                    className="cb-well flex items-center justify-between rounded-2xl px-4 py-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <Store className="h-4 w-4 text-(--cb-primary)" aria-hidden="true" />
                      <span className="text-sm font-semibold">{row.store}</span>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${row.cls}`}>
                      {row.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" aria-labelledby="features-heading" className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-wider text-(--cb-primary)">
                Product Listing Management Software
              </p>
              <h2 id="features-heading" className="mt-2 text-3xl font-bold tracking-tight">
                Everything You Need to List Faster &amp; Reduce Rejections
              </h2>
              <p className="cb-muted mt-3">
                Built for multi-channel ecommerce management across Indian and global seller teams—combining
                single-source catalog editing, bulk product upload software, and marketplace validation.
              </p>
            </div>
            <Link
              href="/features"
              className="inline-flex shrink-0 items-center gap-1.5 text-sm font-bold text-(--cb-primary-ink) hover:underline"
            >
              Explore all features <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {HOME_FEATURES.map((f) => {
              const Icon = FEATURE_ICONS[f.iconName];
              return (
                <article
                  key={f.id}
                  className="cb-pane p-6 transition-transform hover:-translate-y-0.5"
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-(--cb-primary-soft) text-(--cb-primary-ink)">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold">{f.title}</h3>
                  <p className="cb-muted mt-2 text-sm leading-relaxed">{f.desc}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" aria-labelledby="workflow-heading" className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-bold uppercase tracking-wider text-(--cb-primary)">
              How It Works
            </p>
            <h2 id="workflow-heading" className="mt-2 text-3xl font-bold tracking-tight">
              From Excel or CSV Spreadsheet to Validated Marketplace Listings in 4 Steps
            </h2>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((s) => (
              <article key={s.step} className={`cb-tile ${s.tone} p-6 shadow-sm`}>
                <span className="cb-muted text-xs font-extrabold tracking-widest">
                  STEP {s.step}
                </span>
                <h3 className="mt-2 text-lg font-bold">{s.title}</h3>
                <p className="cb-muted mt-2 text-sm leading-relaxed">{s.desc}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Bulk Upload & Validation Spotlight */}
      <section aria-labelledby="validation-spotlight-heading" className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="cb-pane grid gap-8 p-6 sm:p-10 lg:grid-cols-2 lg:items-center">
            <div className="space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-(--cb-primary)">
                Bulk Upload &amp; Pre-Publish Validation
              </p>
              <h2 id="validation-spotlight-heading" className="text-3xl font-bold tracking-tight">
                Excel &amp; CSV Product Import Built for Marketplace Compliance
              </h2>
              <p className="cb-muted leading-relaxed">
                Avoid manual re-entry and spreadsheet formatting mistakes. Download Listora&apos;s
                standardized template, upload CSV or Excel catalogs, map spreadsheet columns cleanly, and
                run automated category validation before publishing across Amazon, Flipkart, Meesho, and Shopify.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="cb-well rounded-2xl p-5">
                <h3 className="text-base font-bold">Template-Guided Bulk Import</h3>
                <p className="cb-muted mt-1.5 text-sm">
                  Supports SKU, price, stock quantity, HSN codes, GST percentages, shipping weight, variants, and image URLs.
                </p>
              </div>
              <div className="cb-well rounded-2xl p-5">
                <h3 className="text-base font-bold">Row-Level Error Reports</h3>
                <p className="cb-muted mt-1.5 text-sm">
                  Identify missing category fields or invalid tax slabs immediately and export clean CSV error reports.
                </p>
              </div>
              <div className="cb-well rounded-2xl p-5">
                <h3 className="text-base font-bold">Schema Mapping Preview</h3>
                <p className="cb-muted mt-1.5 text-sm">
                  Inspect exact channel field mappings across connected marketplaces before running a publish batch.
                </p>
              </div>
              <div className="cb-well rounded-2xl p-5">
                <h3 className="text-base font-bold">Per-Target Publish Retry</h3>
                <p className="cb-muted mt-1.5 text-sm">
                  Track Published vs Failed status per seller store and retry individual targets without re-uploading.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Supported Marketplaces */}
      <section id="marketplaces" aria-labelledby="marketplaces-heading" className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-wider text-(--cb-primary)">
                Multi-Marketplace Integrations
              </p>
              <h2 id="marketplaces-heading" className="mt-2 text-3xl font-bold tracking-tight">
                Amazon, Flipkart, Meesho &amp; Shopify Seller Management
              </h2>
              <p className="cb-muted mt-3">
                Extensible marketplace connector architecture designed around official OAuth flows,
                encrypted token storage, and channel-specific listing validation schemas.
              </p>
            </div>
            <Link
              href="/marketplaces"
              className="inline-flex shrink-0 items-center gap-1.5 text-sm font-bold text-(--cb-primary-ink) hover:underline"
            >
              View marketplace schemas <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <DynamicMarketplacesGrid />
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" aria-labelledby="pricing-heading" className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-bold uppercase tracking-wider text-(--cb-primary)">
                Seller Benefits &amp; Plans
              </p>
              <h2 id="pricing-heading" className="text-3xl font-bold tracking-tight">
                Start Free with Full Multi-Account Flexibility
              </h2>
              <p className="cb-muted leading-relaxed">
                During the initial release, sellers can connect multiple marketplace accounts without a fixed account cap.
                Future paid plans and tier limits can be enabled seamlessly as your catalog operations grow.
              </p>
              <ul className="space-y-2.5 pt-2 text-sm">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-(--cb-up)" aria-hidden="true" />
                  <span>Eliminate duplicate manual entry across seller portals</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-(--cb-up)" aria-hidden="true" />
                  <span>Validate HSN, GST, GTIN &amp; category rules before publishing</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-(--cb-up)" aria-hidden="true" />
                  <span>Built-in ticket support &amp; 28-hour refund review policy</span>
                </li>
              </ul>
            </div>

            <DynamicPlansGrid />
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" aria-labelledby="faq-heading" className="py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-(--cb-primary)">FAQ</p>
            <h2 id="faq-heading" className="mt-2 text-3xl font-bold tracking-tight">
              Frequently Asked Questions
            </h2>
          </div>
          <div className="mt-10 space-y-3">
            {HOME_FAQS.map((item, idx) => (
              <details
                key={item.q}
                open={idx === 0}
                className="group cb-pane overflow-hidden"
              >
                <summary className="flex w-full cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left font-bold [&::-webkit-details-marker]:hidden">
                  <span>{item.q}</span>
                  <ChevronDown
                    aria-hidden="true"
                    className="h-5 w-5 shrink-0 cb-muted transition-transform group-open:rotate-180"
                  />
                </summary>
                <div className="cb-muted px-5 pb-4 text-sm leading-relaxed">{item.a}</div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" aria-labelledby="contact-heading" className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="cb-ocean grid gap-10 p-6 sm:p-10 lg:grid-cols-2">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
                <HeadphonesIcon className="h-3.5 w-3.5" aria-hidden="true" /> Seller Support &amp; Inquiries
              </div>
              <h2 id="contact-heading" className="text-3xl font-bold">
                Need Help Onboarding Your Seller Accounts?
              </h2>
              <p className="cb-muted leading-relaxed">
                Have questions about bulk CSV/Excel templates, Amazon SP-API or Shopify OAuth connections,
                or custom workspace branding? Send an inquiry here or sign in to open a support ticket.
              </p>
              <div className="flex flex-wrap items-center gap-4 pt-2 text-sm">
                <Link href="/login" className="font-semibold underline hover:no-underline">
                  Sign in for Support Center
                </Link>
                <Link href="/features" className="font-semibold underline hover:no-underline">
                  Review Platform Capabilities
                </Link>
              </div>
            </div>

            <PublicContactForm />
          </div>
        </div>
      </section>
    </PublicShellFrame>
  );
}

export function LandingPageClient() {
  return <HomeLandingContent />;
}
