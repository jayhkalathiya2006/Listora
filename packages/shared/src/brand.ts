export const DEFAULT_BRAND_CONFIG = {
  appName: 'Listora',
  tagline: 'Multi-Platform Product Listing & Seller Management System',
  primaryColorHex: '#2563EB',
  secondaryColorHex: '#0F172A',
} as const;

export const POLICY_DEFAULTS = {
  refundWindowHours: 28,
  refundWindowAnchor: 'PURCHASE_TIME' as 'PURCHASE_TIME' | 'CANCELLATION_TIME',
  expiredPlanBehavior: 'MOVE_TO_FREE_PLAN' as 'MOVE_TO_FREE_PLAN' | 'NO_ACTIVE_PLAN',
  listingHistoryRetentionHours: 72,
} as const;
