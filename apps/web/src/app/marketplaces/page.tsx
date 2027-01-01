import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Layers } from 'lucide-react';
import { MARKETPLACE_DEFINITIONS } from '@listing/shared';
import { PublicShellFrame } from '@/components/landing/public-shell';
import { formatAvailabilityBadge } from '@/lib/marketing-data';
import { buildCanonicalUrl, buildPublicMetadata, SITE_NAME } from '@/lib/seo';

export const metadata: Metadata = buildPublicMetadata({
  title: 'Amazon, Flipkart, Meesho & Shopify Marketplace Integrations',
  description:
    'Review Listora marketplace integrations for Amazon Seller Central, Flipkart Seller Hub, Meesho Supplier Panel, and Shopify Storefront—including supported categories and validation attributes.',
  path: '/marketplaces',
});

const marketplacesSchema = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebPage',
      '@id': buildCanonicalUrl('/marketplaces'),
      url: buildCanonicalUrl('/marketplaces'),
      name: `Supported Marketplaces | ${SITE_NAME}`,
      description:
        'Amazon, Flipkart, Meesho, and Shopify marketplace listing integrations and schema validation specs supported by Listora.',
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: buildCanonicalUrl('/') },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Marketplaces',
          item: buildCanonicalUrl('/marketplaces'),
        },
      ],
    },
  ],
};

export default function MarketplacesPage() {
  const definitions = Object.values(MARKETPLACE_DEFINITIONS);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(marketplacesSchema) }}
      />
      <PublicShellFrame>
        <section aria-labelledby="marketplaces-page-heading" className="py-14 sm:py-20">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <nav aria-label="Breadcrumb" className="mb-6 text-xs font-semibold cb-muted">
              <ol className="flex items-center gap-2">
                <li>
                  <Link href="/" className="hover:underline">
                    Home
                  </Link>
                </li>
                <li aria-hidden="true">/</li>
                <li className="text-(--cb-text)">Marketplaces</li>
              </ol>
            </nav>

            <div className="max-w-3xl space-y-5">
              <p className="text-xs font-bold uppercase tracking-wider text-(--cb-primary)">
                Multi-Channel Ecommerce Management
              </p>
              <h1 id="marketplaces-page-heading" className="text-4xl font-bold tracking-tight sm:text-5xl">
                Amazon, Flipkart, Meesho &amp; Shopify Listing Schemas
              </h1>
              <p className="cb-muted text-lg leading-relaxed">
                Each marketplace validates different required product attributes, image counts, title lengths,
                and tax classifications. Listora maps your central product record to each channel&apos;s exact schema
                before publishing—with transparent integration status and multi-account isolation.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link href="/signup" className="cb-btn cb-btn-ink h-11 px-6 text-sm">
                  Connect Seller Accounts <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link href="/features" className="cb-btn h-11 px-6 text-sm">
                  Review Bulk Upload Tools
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="marketplace-specs-heading" className="pb-16">
          <div className="mx-auto max-w-7xl space-y-6 px-4 sm:px-6 lg:px-8">
            <h2 id="marketplace-specs-heading" className="sr-only">
              Marketplace Integration Specifications
            </h2>
            {definitions.map((mp) => (
              <article key={mp.code} className="cb-pane p-6 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-(--cb-line) pb-5">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="rounded-full bg-(--cb-primary-soft) px-3 py-1 text-xs font-bold text-(--cb-primary-ink)">
                        {mp.code}
                      </span>
                      <span className="cb-well rounded-full px-3 py-1 text-xs font-semibold">
                        {formatAvailabilityBadge(mp.apiAvailabilityStatus)}
                      </span>
                    </div>
                    <h3 className="text-2xl font-bold">{mp.displayName}</h3>
                    <p className="cb-muted max-w-3xl text-sm leading-relaxed">{mp.apiNote}</p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="cb-well rounded-xl px-3 py-2">
                      Title limit: {mp.maxTitleLength} chars
                    </span>
                    <span className="cb-well rounded-xl px-3 py-2">
                      Images: {mp.minImages}–{mp.maxImages}
                    </span>
                    <span className="cb-well rounded-xl px-3 py-2">
                      Variants: {mp.supportsVariants ? 'Supported' : 'Single SKU'}
                    </span>
                  </div>
                </div>

                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {mp.supportedCategories.map((cat) => (
                    <div key={cat.code} className="cb-well rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-bold text-sm flex items-center gap-1.5">
                          <Layers className="h-4 w-4 text-(--cb-primary)" aria-hidden="true" />
                          {cat.name}
                        </h4>
                        <span className="font-mono text-[11px] cb-faint">{cat.code}</span>
                      </div>
                      <ul className="space-y-1.5 text-xs cb-muted">
                        {cat.requiredFields.map((field) => (
                          <li key={field.key} className="flex items-start gap-1.5">
                            <CheckCircle2
                              className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                                field.required ? 'text-(--cb-up)' : 'text-(--cb-faint)'
                              }`}
                              aria-hidden="true"
                            />
                            <span>
                              <strong className="text-(--cb-text)">{field.label}</strong>
                              {field.required ? ' (Required)' : ' (Optional)'} — {field.description}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>
      </PublicShellFrame>
    </>
  );
}
