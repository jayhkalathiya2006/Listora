import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  Layers,
  Palette,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { BULK_IMPORT_TEMPLATE_COLUMNS } from '@listing/shared';
import { PublicShellFrame } from '@/components/landing/public-shell';
import { HOME_FEATURES, WORKFLOW_STEPS } from '@/lib/marketing-data';
import { buildCanonicalUrl, buildPublicMetadata, SITE_NAME } from '@/lib/seo';

export const metadata: Metadata = buildPublicMetadata({
  title: 'Product Listing & Bulk Upload Features',
  description:
    'Explore Listora multi-marketplace listing software features including bulk Excel and CSV product import, category field validation, unlimited initial seller accounts, and workspace branding.',
  path: '/features',
});

const FEATURE_ICONS = {
  layers: Layers,
  spreadsheet: FileSpreadsheet,
  store: Store,
  shield: ShieldCheck,
  palette: Palette,
  clock: Clock,
};

const featuresSchema = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebPage',
      '@id': buildCanonicalUrl('/features'),
      url: buildCanonicalUrl('/features'),
      name: `Product Listing & Bulk Upload Features | ${SITE_NAME}`,
      description:
        'Explore Listora multi-marketplace listing software features including bulk Excel and CSV product import, category field validation, and seller account management.',
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: buildCanonicalUrl('/') },
        { '@type': 'ListItem', position: 2, name: 'Features', item: buildCanonicalUrl('/features') },
      ],
    },
  ],
};

export default function FeaturesPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(featuresSchema) }}
      />
      <PublicShellFrame>
        <section aria-labelledby="features-hero-heading" className="py-14 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <nav aria-label="Breadcrumb" className="mb-6 text-xs font-semibold cb-muted">
              <ol className="flex items-center gap-2">
                <li>
                  <Link href="/" className="hover:underline">
                    Home
                  </Link>
                </li>
                <li aria-hidden="true">/</li>
                <li className="text-(--cb-text)">Features</li>
              </ol>
            </nav>

            <div className="max-w-3xl space-y-5">
              <p className="text-xs font-bold uppercase tracking-wider text-(--cb-primary)">
                Product Listing Management Software
              </p>
              <h1 id="features-hero-heading" className="text-4xl font-bold tracking-tight sm:text-5xl">
                Built for Bulk Upload, Validation &amp; Multi-Marketplace Seller Operations
              </h1>
              <p className="cb-muted text-lg leading-relaxed">
                Eliminate repetitive copy-pasting across seller panels. Manage manual product records,
                bulk Excel &amp; CSV product imports, category schema checks, and multi-account publishing
                from one structured online seller management platform.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link href="/signup" className="cb-btn cb-btn-ink h-11 px-6 text-sm">
                  Start Free Account <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link href="/marketplaces" className="cb-btn h-11 px-6 text-sm">
                  Supported Marketplaces
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="core-capabilities-heading" className="pb-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 id="core-capabilities-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">
              Core Platform Capabilities
            </h2>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {HOME_FEATURES.map((f) => {
                const Icon = FEATURE_ICONS[f.iconName];
                return (
                  <article key={f.id} className="cb-pane p-6">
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

        <section aria-labelledby="csv-schema-heading" className="py-12">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="cb-pane p-6 sm:p-10 space-y-6">
              <div className="max-w-3xl space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-(--cb-primary)">
                  Bulk Product Upload Software
                </p>
                <h2 id="csv-schema-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">
                  Standardized Excel &amp; CSV Import Columns
                </h2>
                <p className="cb-muted text-sm leading-relaxed">
                  Import catalogs in Excel (.xlsx) or CSV (.csv) format using interactive column mapping,
                  row validation previews, and CSV error report exports. Supported standardized columns:
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {BULK_IMPORT_TEMPLATE_COLUMNS.map((col) => (
                  <span
                    key={col}
                    className="cb-well rounded-full px-3 py-1.5 font-mono text-xs font-semibold"
                  >
                    {col}
                  </span>
                ))}
              </div>
              <ul className="grid gap-3 pt-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-(--cb-up)" aria-hidden="true" />
                  <span>Downloadable .xlsx and .csv templates</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-(--cb-up)" aria-hidden="true" />
                  <span>Pre-commit row validation &amp; error export</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-(--cb-up)" aria-hidden="true" />
                  <span>Publish imported batches immediately</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section aria-labelledby="workflow-steps-heading" className="py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <h2 id="workflow-steps-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">
              End-to-End Multi-Channel Listing Workflow
            </h2>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {WORKFLOW_STEPS.map((s) => (
                <article key={s.step} className={`cb-tile ${s.tone} p-6 shadow-sm`}>
                  <span className="cb-muted text-xs font-extrabold tracking-widest">STEP {s.step}</span>
                  <h3 className="mt-2 text-lg font-bold">{s.title}</h3>
                  <p className="cb-muted mt-2 text-sm leading-relaxed">{s.desc}</p>
                </article>
              ))}
            </div>
          </div>
        </section>
      </PublicShellFrame>
    </>
  );
}
