import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicShellFrame } from '@/components/landing/public-shell';
import { buildCanonicalUrl, buildPublicMetadata, SITE_NAME } from '@/lib/seo';

export const metadata: Metadata = buildPublicMetadata({
  title: 'Privacy Policy',
  description:
    'Read the Listora Privacy Policy detailing server-side AES-256-GCM encryption for seller API tokens, OAuth data handling, 72-hour history cleanup, and merchant compliance webhooks.',
  path: '/privacy-policy',
});

const privacySchema = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebPage',
      '@id': buildCanonicalUrl('/privacy-policy'),
      url: buildCanonicalUrl('/privacy-policy'),
      name: `Privacy Policy | ${SITE_NAME}`,
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: buildCanonicalUrl('/') },
        {
          '@type': 'ListItem',
          position: 2,
          name: 'Privacy Policy',
          item: buildCanonicalUrl('/privacy-policy'),
        },
      ],
    },
  ],
};

export default function PrivacyPolicyPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(privacySchema) }}
      />
      <PublicShellFrame>
        <section aria-labelledby="privacy-heading" className="py-14 sm:py-20">
          <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 space-y-8">
            <nav aria-label="Breadcrumb" className="text-xs font-semibold cb-muted">
              <ol className="flex items-center gap-2">
                <li>
                  <Link href="/" className="hover:underline">
                    Home
                  </Link>
                </li>
                <li aria-hidden="true">/</li>
                <li className="text-(--cb-text)">Privacy Policy</li>
              </ol>
            </nav>

            <header className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-(--cb-primary)">
                Legal &amp; Security
              </p>
              <h1 id="privacy-heading" className="text-4xl font-bold tracking-tight">
                {SITE_NAME} Privacy Policy
              </h1>
              <p className="cb-muted text-sm">
                How {SITE_NAME} protects seller account credentials, product catalog data, and marketplace authorizations.
              </p>
            </header>

            <div className="cb-pane p-6 sm:p-8 space-y-6 text-sm leading-relaxed cb-muted">
              <section className="space-y-2">
                <h2 className="text-lg font-bold text-(--cb-text)">1. Account &amp; Catalog Information</h2>
                <p>
                  {SITE_NAME} collects account registration details (name, business email, and optional phone
                  number), product catalog information (titles, SKUs, descriptions, pricing, images, and tax attributes),
                  and seller-initiated support tickets solely to provide multi-marketplace listing management tools.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-(--cb-text)">2. Encrypted Marketplace Credentials</h2>
                <p>
                  OAuth access tokens and refresh tokens obtained during seller account authorization (such as
                  Amazon SP-API and Shopify OAuth) are transmitted and stored strictly server-side using AES-256-GCM
                  encryption. Raw credentials and client secrets are never exposed to frontend browser code or
                  public search engines.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-(--cb-text)">3. Multi-Tenant Isolation</h2>
                <p>
                  Every seller account connection, catalog item, spreadsheet import job, listing log, and workspace
                  branding setting is scoped to the authenticated user account. One seller cannot access another
                  seller&apos;s store credentials or catalog entries.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-(--cb-text)">4. 72-Hour Listing Log Cleanup</h2>
                <p>
                  Temporary publishing payload logs and listing run history entries inside {SITE_NAME} are
                  automatically purged after 72 hours. This cleanup does not delete or alter active listings on
                  connected third-party marketplaces.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-(--cb-text)">5. Merchant Uninstall &amp; Compliance Webhooks</h2>
                <p>
                  When a merchant uninstalls an integration (such as Shopify&apos;s <code>app/uninstalled</code> webhook)
                  or submits data privacy webhooks (<code>customers/data_request</code>, <code>customers/redact</code>,
                  <code>shop/redact</code>), {SITE_NAME} verifies HMAC-SHA256 signatures using the raw request body,
                  processes requests idempotently, and revokes disconnected store credentials cleanly.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-lg font-bold text-(--cb-text)">6. Contact</h2>
                <p>
                  For privacy questions or data removal requests, please submit an inquiry via the{' '}
                  <Link href="/#contact" className="font-semibold text-(--cb-primary-ink) hover:underline">
                    Contact section
                  </Link>{' '}
                  or sign in to open a ticket in your Support Center.
                </p>
              </section>
            </div>
          </div>
        </section>
      </PublicShellFrame>
    </>
  );
}
