import { ApiAvailabilityStatus, MarketplaceCode } from '@listing/shared';

export interface PublicMarketplaceCard {
  code: MarketplaceCode;
  name: string;
  badge: string;
  keywordTag: string;
  desc: string;
  capabilities: string[];
}

export interface PublicPlanCard {
  id: string;
  code: string;
  name: string;
  description: string | null;
  priceAmount: number;
  currency: string;
  billingCycle: string;
  isFreePlan: boolean;
}

export const STATIC_MARKETPLACES: PublicMarketplaceCard[] = [
  {
    code: MarketplaceCode.AMAZON,
    name: 'Amazon Seller Central',
    badge: 'SP-API OAuth',
    keywordTag: 'Amazon Product Listing Management',
    desc: 'Streamline Amazon product listing management with SP-API LWA OAuth account connections, category type schemas, GTIN/brand checks, and size-color variations across Apparel, Electronics, and Home & Kitchen.',
    capabilities: [
      'SP-API Listings Items & Product Type schemas',
      'Multi-store OAuth 2.0 connection management',
      'Up to 9 product images & variant axes',
    ],
  },
  {
    code: MarketplaceCode.FLIPKART,
    name: 'Flipkart Seller Hub',
    badge: 'Seller API v3',
    keywordTag: 'Flipkart Seller Management',
    desc: 'Simplify Flipkart seller management with vertical-level catalog mapping, mandatory HSN code validation, GST % slab checks, brand fields, and fashion or electronics attribute templates.',
    capabilities: [
      'Flipkart Seller Listings API v3 OAuth architecture',
      'HSN code & GST tax slab verification',
      'Lifestyle, fashion & electronics schemas',
    ],
  },
  {
    code: MarketplaceCode.MEESHO,
    name: 'Meesho Supplier Panel',
    badge: 'Partner Pending Sandbox',
    keywordTag: 'Meesho Product Listing',
    desc: 'Prepare structured Meesho product listing records with catalog titles, net shipping weight, HSN codes, and GST percentages inside a verified partner-pending adapter before supplier upload.',
    capabilities: [
      'Structured supplier catalog field validation',
      'Net weight (g), HSN & GST % checks',
      'Explicit partner onboarding status transparency',
    ],
  },
  {
    code: MarketplaceCode.SHOPIFY,
    name: 'Shopify Storefront',
    badge: 'Admin GraphQL & OAuth',
    keywordTag: 'Shopify Product Management',
    desc: 'Automate Shopify product management across multiple storefronts using direct Shopify OAuth installation, Admin GraphQL productSet mutations, staged media uploads, and compliance webhooks.',
    capabilities: [
      'Shopify OAuth 2.0 with HMAC-SHA256 validation',
      'Admin GraphQL productSet & media staging',
      'GDPR & uninstall webhook automation',
    ],
  },
];

export const STATIC_DEFAULT_PLANS: PublicPlanCard[] = [
  {
    id: 'free-starter-plan',
    code: 'FREE',
    name: 'Free Starter Plan',
    description:
      'Starter multi-channel ecommerce management with multi-account seller connections, manual & Excel/CSV bulk product import, and pre-publish validation.',
    priceAmount: 0,
    currency: 'INR',
    billingCycle: 'FREE',
    isFreePlan: true,
  },
];

export const HOME_FEATURES = [
  {
    id: 'single-source',
    iconName: 'layers' as const,
    title: 'Single Product Source & Catalog Management',
    desc: 'Use centralized product listing management software to enter titles, SKUs, descriptions, HSN/GST metadata, prices, images, and variants once—then reuse them across every connected store.',
  },
  {
    id: 'bulk-upload',
    iconName: 'spreadsheet' as const,
    title: 'Bulk Product Upload Software (Excel & CSV)',
    desc: 'Speed up Excel CSV product import with standardized spreadsheet templates, interactive column mapping, row-level pre-commit validation, and downloadable error reports.',
  },
  {
    id: 'multi-account',
    iconName: 'store' as const,
    title: 'Multi-Marketplace Seller Account Management',
    desc: 'Operate a unified online seller management platform linking multiple Amazon, Flipkart, Meesho, and Shopify seller accounts with AES-256-GCM server-side token encryption.',
  },
  {
    id: 'validation',
    iconName: 'shield' as const,
    title: 'Pre-Publish Product Validation & Field Mapping',
    desc: 'Automatically validate marketplace-specific category schemas, HSN codes, GST slabs, GTIN barcodes, and shipping weights before publishing to reduce rejections.',
  },
  {
    id: 'branding',
    iconName: 'palette' as const,
    title: 'Tenant-Isolated Workspace Branding',
    desc: 'Customize your workspace with your company logo, website URL, and brand hex colors—strictly isolated per seller organization.',
  },
  {
    id: 'history',
    iconName: 'clock' as const,
    title: '72-Hour Automated History Hygiene',
    desc: 'Temporary publishing logs inside Listora auto-clean after 72 hours for cleaner workspace privacy while leaving live marketplace listings untouched.',
  },
];

export const WORKFLOW_STEPS = [
  {
    step: '01',
    tone: 'cb-sky',
    title: 'Connect Seller Accounts',
    desc: 'Link multiple Amazon, Flipkart, Meesho, or Shopify storefronts using official OAuth flows and AES-256-GCM encrypted server-side credential storage.',
  },
  {
    step: '02',
    tone: 'cb-mint',
    title: 'Create or Import Products',
    desc: 'Add products manually with size/color variants and images, or upload hundreds of SKUs cleanly using Excel (.xlsx) and CSV (.csv) templates.',
  },
  {
    step: '03',
    tone: 'cb-lemon',
    title: 'Validate Marketplace Rules',
    desc: 'Preview field mappings against Amazon, Flipkart, Meesho, and Shopify category rules to fix missing HSN, GST, GTIN, or weight fields upfront.',
  },
  {
    step: '04',
    tone: 'cb-coral',
    title: 'Publish & Monitor Results',
    desc: 'Run multi-channel batch publishing in one click, monitor per-account publish statuses, and retry failed targets with actionable error feedback.',
  },
];

export const HOME_FAQS = [
  {
    q: 'Can I connect multiple seller accounts on the same marketplace in Listora?',
    a: 'Yes. Listora is a multi-marketplace listing software platform that lets you connect multiple seller accounts per channel—such as two Amazon stores or multiple Shopify storefronts—as well as accounts across different marketplaces without an artificial initial limit.',
  },
  {
    q: 'How does Excel and CSV bulk product import work?',
    a: 'Download Listora’s standardized CSV or Excel template containing columns for title, SKU, description, category, price, currency, stock quantity, brand, HSN code, GST percentage, weight, and image URLs. Upload your sheet, map columns interactively, validate every row, and commit valid products straight to your catalog.',
  },
  {
    q: 'Which ecommerce marketplaces does Listora support and what are their current API modes?',
    a: 'Listora supports Amazon Seller Central (SP-API LWA OAuth), Flipkart Seller Hub (Seller API v3), Shopify Storefront (direct OAuth + Admin GraphQL API), and Meesho Supplier Panel (structured adapter running in partner-pending sandbox mode until official Meesho partner approval).',
  },
  {
    q: 'How does product validation prevent rejected marketplace listings?',
    a: 'Before you trigger a publish batch, Listora validates your catalog entries against each target marketplace category schema—checking required attributes like Amazon GTIN and brand, Flipkart HSN code and GST slab, Meesho net weight, and title length limits—and gives you an interactive preview.',
  },
  {
    q: 'Does the 72-hour automatic history cleanup remove my live listings?',
    a: 'No. The 72-hour retention cleanup removes only temporary listing run logs stored inside Listora. Your active product listings published on Amazon, Flipkart, Meesho, or Shopify remain completely unaffected.',
  },
  {
    q: 'How are seller API credentials and store tokens secured?',
    a: 'Marketplace OAuth tokens and credentials are never stored in browser localStorage. All secrets are encrypted server-side with AES-256-GCM, and tenant ownership checks isolate every seller’s accounts, products, and custom workspace branding.',
  },
];

export function formatAvailabilityBadge(status: string): string {
  switch (status) {
    case ApiAvailabilityStatus.LIVE:
      return 'Live API';
    case ApiAvailabilityStatus.PARTNER_PENDING:
      return 'Partner Pending';
    case ApiAvailabilityStatus.SANDBOX_ONLY:
      return 'Sandbox / OAuth';
    default:
      return status.replace(/_/g, ' ');
  }
}
