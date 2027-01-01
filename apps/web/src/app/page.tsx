import type { Metadata } from 'next';
import { HomeLandingContent } from '@/components/landing/landing-page';
import { HOME_FAQS } from '@/lib/marketing-data';
import {
  buildPublicMetadata,
  DEFAULT_SEO_DESCRIPTION,
  DEFAULT_SEO_TITLE,
  SITE_NAME,
  SITE_URL,
} from '@/lib/seo';

export const metadata: Metadata = buildPublicMetadata({
  absoluteTitle: DEFAULT_SEO_TITLE,
  description: DEFAULT_SEO_DESCRIPTION,
  path: '/',
});

const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE_URL}/#organization`,
      name: SITE_NAME,
      url: SITE_URL,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_URL}/listora-logo.jpg`,
        width: 2000,
        height: 2000,
      },
      description:
        'Multi-marketplace product listing and online seller management platform supporting Amazon Seller Central, Flipkart Seller Hub, Meesho Supplier Panel, and Shopify Storefront.',
      contactPoint: {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        url: `${SITE_URL}/#contact`,
        availableLanguage: ['English'],
      },
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: SITE_URL,
      name: SITE_NAME,
      description: DEFAULT_SEO_DESCRIPTION,
      publisher: {
        '@id': `${SITE_URL}/#organization`,
      },
    },
    {
      '@type': 'SoftwareApplication',
      '@id': `${SITE_URL}/#software`,
      name: SITE_NAME,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web',
      url: SITE_URL,
      description: DEFAULT_SEO_DESCRIPTION,
      provider: {
        '@id': `${SITE_URL}/#organization`,
      },
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'INR',
        category: 'Free Starter Plan',
      },
      featureList: [
        'Single product catalog source with multi-marketplace publishing',
        'Excel and CSV bulk product import with column mapping and error reports',
        'Marketplace category validation for Amazon, Flipkart, Meesho, and Shopify',
        'Multi-account OAuth seller management with AES-256-GCM encrypted credentials',
        '72-hour automated listing history cleanup',
        'Tenant-isolated workspace branding',
      ],
    },
    {
      '@type': 'FAQPage',
      '@id': `${SITE_URL}/#faq`,
      mainEntity: HOME_FAQS.map((item) => ({
        '@type': 'Question',
        name: item.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.a,
        },
      })),
    },
  ],
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <HomeLandingContent />
    </>
  );
}
