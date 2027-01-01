import { ApiAvailabilityStatus, MarketplaceCode } from './enums';

export interface MarketplaceFieldRequirement {
  key: string;
  label: string;
  type: 'string' | 'number' | 'select' | 'array';
  required: boolean;
  maxLength?: number;
  options?: string[];
  description: string;
  commonSourceField?: string;
}

export interface MarketplaceDefinition {
  code: MarketplaceCode;
  displayName: string;
  supportsVariants: boolean;
  apiAvailabilityStatus: ApiAvailabilityStatus;
  rateLimitRpm: number;
  minImages: number;
  maxImages: number;
  maxTitleLength: number;
  supportedCategories: Array<{
    code: string;
    name: string;
    variantAxes: string[];
    requiredFields: MarketplaceFieldRequirement[];
  }>;
  apiNote: string;
}

export const MARKETPLACE_DEFINITIONS: Record<MarketplaceCode, MarketplaceDefinition> = {
  [MarketplaceCode.AMAZON]: {
    code: MarketplaceCode.AMAZON,
    displayName: 'Amazon Seller Central',
    supportsVariants: true,
    apiAvailabilityStatus: ApiAvailabilityStatus.SANDBOX_ONLY,
    rateLimitRpm: 120,
    minImages: 1,
    maxImages: 9,
    maxTitleLength: 200,
    apiNote:
      'Uses Amazon Selling Partner API (SP-API) LWA OAuth + Listings Items & Product Type Definitions APIs. Sandbox mode active until SP-API app credentials are configured.',
    supportedCategories: [
      {
        code: 'APPAREL',
        name: 'Apparel & Fashion',
        variantAxes: ['size', 'color'],
        requiredFields: [
          { key: 'item_name', label: 'Amazon Item Name', type: 'string', required: true, maxLength: 200, description: 'Product title shown on Amazon', commonSourceField: 'title' },
          { key: 'brand', label: 'Brand Name', type: 'string', required: true, description: 'Registered or generic brand', commonSourceField: 'attributes.brand' },
          { key: 'external_product_id', label: 'GTIN / EAN / UPC', type: 'string', required: true, description: 'Standard barcode or GTIN exemption', commonSourceField: 'attributes.gtin' },
          { key: 'country_of_origin', label: 'Country of Origin', type: 'string', required: true, description: 'ISO country name or code', commonSourceField: 'attributes.country_of_origin' },
          { key: 'bullet_point_1', label: 'Key Feature Bullet 1', type: 'string', required: false, description: 'Primary selling point', commonSourceField: 'attributes.bullet_point_1' },
        ],
      },
      {
        code: 'ELECTRONICS',
        name: 'Electronics & Accessories',
        variantAxes: ['color'],
        requiredFields: [
          { key: 'item_name', label: 'Amazon Item Name', type: 'string', required: true, maxLength: 200, description: 'Product title shown on Amazon', commonSourceField: 'title' },
          { key: 'brand', label: 'Brand Name', type: 'string', required: true, description: 'Brand identifier', commonSourceField: 'attributes.brand' },
          { key: 'model_number', label: 'Model Number', type: 'string', required: true, description: 'Manufacturer model number', commonSourceField: 'attributes.model_number' },
          { key: 'warranty_description', label: 'Warranty Details', type: 'string', required: false, description: 'Warranty period & coverage', commonSourceField: 'attributes.warranty' },
        ],
      },
      {
        code: 'HOME_KITCHEN',
        name: 'Home & Kitchen',
        variantAxes: ['size', 'color'],
        requiredFields: [
          { key: 'item_name', label: 'Amazon Item Name', type: 'string', required: true, maxLength: 200, description: 'Product title shown on Amazon', commonSourceField: 'title' },
          { key: 'brand', label: 'Brand Name', type: 'string', required: true, description: 'Brand identifier', commonSourceField: 'attributes.brand' },
          { key: 'material_type', label: 'Material', type: 'string', required: true, description: 'Primary material', commonSourceField: 'attributes.material' },
        ],
      },
    ],
  },
  [MarketplaceCode.FLIPKART]: {
    code: MarketplaceCode.FLIPKART,
    displayName: 'Flipkart Seller Hub',
    supportsVariants: true,
    apiAvailabilityStatus: ApiAvailabilityStatus.SANDBOX_ONLY,
    rateLimitRpm: 100,
    minImages: 1,
    maxImages: 8,
    maxTitleLength: 180,
    apiNote:
      'Uses Flipkart Seller Listings API v3 with OAuth 2.0 and vertical-level HSN/GST attributes. Sandbox mode active until Flipkart Seller credentials are configured.',
    supportedCategories: [
      {
        code: 'LIFESTYLE_FASHION',
        name: 'Lifestyle & Clothing',
        variantAxes: ['size', 'color'],
        requiredFields: [
          { key: 'product_title', label: 'Flipkart Title', type: 'string', required: true, maxLength: 180, description: 'Catalog product title', commonSourceField: 'title' },
          { key: 'brand', label: 'Brand', type: 'string', required: true, description: 'Approved Flipkart brand', commonSourceField: 'attributes.brand' },
          { key: 'hsn_code', label: 'HSN Code', type: 'string', required: true, description: '8-digit or 6-digit GST HSN code', commonSourceField: 'attributes.hsn_code' },
          { key: 'tax_slab', label: 'GST % Slab', type: 'select', required: true, options: ['0', '5', '12', '18', '28'], description: 'Applicable GST rate', commonSourceField: 'attributes.gst_percent' },
          { key: 'ideal_for', label: 'Ideal For', type: 'select', required: true, options: ['Men', 'Women', 'Boys', 'Girls', 'Unisex'], description: 'Target audience', commonSourceField: 'attributes.ideal_for' },
        ],
      },
      {
        code: 'ELECTRONICS_GADGETS',
        name: 'Electronics & Gadgets',
        variantAxes: ['color'],
        requiredFields: [
          { key: 'product_title', label: 'Flipkart Title', type: 'string', required: true, maxLength: 180, description: 'Catalog product title', commonSourceField: 'title' },
          { key: 'brand', label: 'Brand', type: 'string', required: true, description: 'Approved Flipkart brand', commonSourceField: 'attributes.brand' },
          { key: 'hsn_code', label: 'HSN Code', type: 'string', required: true, description: 'HSN tax classification', commonSourceField: 'attributes.hsn_code' },
          { key: 'model_id', label: 'Model ID', type: 'string', required: true, description: 'Manufacturer model ID', commonSourceField: 'attributes.model_number' },
        ],
      },
    ],
  },
  [MarketplaceCode.MEESHO]: {
    code: MarketplaceCode.MEESHO,
    displayName: 'Meesho Supplier Panel',
    supportsVariants: true,
    apiAvailabilityStatus: ApiAvailabilityStatus.PARTNER_PENDING,
    rateLimitRpm: 60,
    minImages: 1,
    maxImages: 5,
    maxTitleLength: 150,
    apiNote:
      'Meesho catalog write APIs require official Meesho Partner onboarding approval (PRD Section 13). Adapter runs in verified Partner-Pending Sandbox mode.',
    supportedCategories: [
      {
        code: 'ETHNIC_CASUAL',
        name: 'Fashion & Apparel',
        variantAxes: ['size', 'color'],
        requiredFields: [
          { key: 'catalog_name', label: 'Meesho Product Name', type: 'string', required: true, maxLength: 150, description: 'Supplier catalog title', commonSourceField: 'title' },
          { key: 'gst_percent', label: 'GST %', type: 'select', required: true, options: ['0', '5', '12', '18'], description: 'GST slab percentage', commonSourceField: 'attributes.gst_percent' },
          { key: 'hsn_code', label: 'HSN Code', type: 'string', required: true, description: 'Product HSN code', commonSourceField: 'attributes.hsn_code' },
          { key: 'weight_grams', label: 'Net Weight (g)', type: 'number', required: true, description: 'Shipping weight in grams', commonSourceField: 'attributes.weight_grams' },
        ],
      },
      {
        code: 'HOME_UTILITY',
        name: 'Home & Kitchen Utility',
        variantAxes: ['color'],
        requiredFields: [
          { key: 'catalog_name', label: 'Meesho Product Name', type: 'string', required: true, maxLength: 150, description: 'Supplier catalog title', commonSourceField: 'title' },
          { key: 'gst_percent', label: 'GST %', type: 'select', required: true, options: ['0', '5', '12', '18'], description: 'GST slab percentage', commonSourceField: 'attributes.gst_percent' },
          { key: 'weight_grams', label: 'Net Weight (g)', type: 'number', required: true, description: 'Shipping weight in grams', commonSourceField: 'attributes.weight_grams' },
        ],
      },
    ],
  },
  [MarketplaceCode.SHOPIFY]: {
    code: MarketplaceCode.SHOPIFY,
    displayName: 'Shopify Storefront',
    supportsVariants: true,
    apiAvailabilityStatus: ApiAvailabilityStatus.SANDBOX_ONLY,
    rateLimitRpm: 240,
    minImages: 0,
    maxImages: 20,
    maxTitleLength: 255,
    apiNote:
      'Uses Shopify OAuth 2.0 + Admin GraphQL API (productSet & stagedUploadsCreate). Supports multi-store connections.',
    supportedCategories: [
      {
        code: 'GENERAL_MERCHANDISE',
        name: 'General Store Catalog',
        variantAxes: ['size', 'color'],
        requiredFields: [
          { key: 'title', label: 'Shopify Product Title', type: 'string', required: true, maxLength: 255, description: 'Storefront title', commonSourceField: 'title' },
          { key: 'vendor', label: 'Vendor / Brand', type: 'string', required: false, description: 'Storefront vendor name', commonSourceField: 'attributes.brand' },
          { key: 'product_type', label: 'Product Type', type: 'string', required: false, description: 'Shopify collection/product type', commonSourceField: 'category' },
        ],
      },
    ],
  },
};

export const BULK_IMPORT_TEMPLATE_COLUMNS = [
  'title',
  'sku',
  'description',
  'category',
  'subcategory',
  'price',
  'currency',
  'stock_quantity',
  'brand',
  'hsn_code',
  'gst_percent',
  'weight_grams',
  'country_of_origin',
  'variant_size',
  'variant_color',
  'image_url',
] as const;
