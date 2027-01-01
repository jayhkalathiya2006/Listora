import type { Metadata } from 'next';
import Link from 'next/link';
import { POLICY_DEFAULTS } from '@listing/shared';
import { PublicShellFrame } from '@/components/landing/public-shell';
import { buildCanonicalUrl, buildPublicMetadata, SITE_NAME } from '@/lib/seo';

export const metadata: Metadata = buildPublicMetadata({
  title: 'Terms of Service',
  description:
    'Terms of Service governing access to Listora multi-marketplace product listing management software, seller OAuth connections, bulk uploads, and subscription billing.',
  path: '/terms-of-service',
});

const termsSchema = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebPage',
      '@id': buildCanonicalUrl('/terms-of-service'),
      url: buildCanonicalUrl('/terms-of-service'),
      name: `Terms of Service | ${SITE_NAME}`,
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: buildCanonicalUrl('/') },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Terms of Service',
          item: buildCanonicalUrl('/terms-of-service'),
        },
      ],
    },
  ],
};

export default function TermsOfServicePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(termsSchema) }}
      />
      <PublicShellFrame>
        <section aria-labelledby="terms-heading" className="py-14 sm:py-20">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 space-y-8">
            <nav aria-label="Breadcrumb" className="text-xs font-semibold cb-muted">
              <ol className="flex items-center gap-2">
                <li>
                  <Link href="/" className="hover:underline">
                    Home
                  </Link>
                </li>
                <li aria-hidden="true">/</li>
                <li className="text-(--cb-text)">Terms of Service</li>
              </ol>
            </nav>

            <header className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-(--cb-primary)">
                Platform Terms
              </p>
              <h1 id="terms-heading" className="text-4xl font-bold tracking-tight">
                {SITE_NAME} Terms of Service
              </h1>
              <p className="cb-muted text-sm">
                Terms governing use of {SITE_NAME}&apos;s product listing, bulk import, and marketplace integration services.
              </p>
            </header>

            <div className="cb-pane p-6 sm:p-8 space-y-6 text-sm leading-relaxed cb-muted">
              <section className="space-y-2">
                <h2 className="text-lg font-bold text-(--cb-text)">1. Authorized Seller Use</h2>
                <p>
                  You may connect only third-party marketplace accounts (Amazon Seller Central, Flipkart Seller Hub,
                  Meesho Supplier Panel, or Shopify Storefront) that you own or are explicitly authorized to manage.
                  Each seller remains responsible for complying with the respective marketplace&apos;s merchant policies,
                  pricing rules, tax accuracy, and catalog standards.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-(--cb-text)">2. Product Data &amp; Bulk Imports</h2>
                <p>
                  Sellers are responsible for the accuracy of SKUs, titles, descriptions, HSN codes, GST percentages,
                  barcodes, and product images entered manually or uploaded through Excel/CSV bulk imports.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-(--cb-text)">3. API Availability Modes</h2>
                <p>
                  External marketplace connectors operate strictly within their approved API capabilities (such as
                  Live, Sandbox, or Partner-Pending modes) as displayed inside the Seller Accounts interface.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-(--cb-text)">4. Subscriptions &amp; Refund Policy</h2>
                <p>
                  Starter usage is available under the Free Plan. Where paid subscription plans apply, refund
                  requests submitted within the {POLICY_DEFAULTS.refundWindowHours}-hour review window from
                  purchase are evaluated according to platform billing review rules.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-(--cb-text)">5. Support &amp; Inquiries</h2>
                <p>
                  Questions regarding account terms or marketplace compliance can be raised via the{' '}
                  <Link href="/#contact" className="font-semibold text-(--cb-primary-ink) hover:underline">
                    Contact form
                  </Link>{' '}
                  or the authenticated Support Center.
                </p>
              </section>
            </div>
          </div>
        </section>
      </PublicShellFrame>
    </>
  );
}
