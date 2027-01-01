export enum UserStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  INACTIVE = 'INACTIVE',
}

export enum ActorType {
  USER = 'USER',
  SUPER_ADMIN = 'SUPER_ADMIN',
  SYSTEM = 'SYSTEM',
}

export enum MarketplaceCode {
  AMAZON = 'AMAZON',
  FLIPKART = 'FLIPKART',
  MEESHO = 'MEESHO',
  SHOPIFY = 'SHOPIFY',
}

export enum ApiAvailabilityStatus {
  LIVE = 'LIVE',
  SANDBOX_ONLY = 'SANDBOX_ONLY',
  PARTNER_PENDING = 'PARTNER_PENDING',
}

export enum ConnectionStatus {
  CONNECTED = 'CONNECTED',
  DISCONNECTED = 'DISCONNECTED',
  REAUTH_REQUIRED = 'REAUTH_REQUIRED',
  ERROR = 'ERROR',
}

export enum AccountEnvironmentMode {
  SANDBOX = 'SANDBOX',
  LIVE = 'LIVE',
}

export enum ProductStatus {
  DRAFT = 'DRAFT',
  READY = 'READY',
  ARCHIVED = 'ARCHIVED',
}

export enum ProductSource {
  MANUAL = 'MANUAL',
  BULK_EXCEL = 'BULK_EXCEL',
  BULK_CSV = 'BULK_CSV',
  DUPLICATED = 'DUPLICATED',
}

export enum ImportFileType {
  XLSX = 'XLSX',
  CSV = 'CSV',
}

export enum ImportJobStatus {
  UPLOADED = 'UPLOADED',
  MAPPED = 'MAPPED',
  VALIDATED = 'VALIDATED',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

export enum ImportRowStatus {
  VALID = 'VALID',
  INVALID = 'INVALID',
  IMPORTED = 'IMPORTED',
}

export enum MappingValidationStatus {
  VALID = 'VALID',
  INVALID = 'INVALID',
  WARNINGS = 'WARNINGS',
}

export enum PublishBatchStatus {
  QUEUED = 'QUEUED',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  PARTIAL_SUCCESS = 'PARTIAL_SUCCESS',
  FAILED = 'FAILED',
}

export enum ListingStatus {
  PENDING = 'PENDING',
  PUBLISHED = 'PUBLISHED',
  FAILED = 'FAILED',
  REJECTED = 'REJECTED',
}

export enum ListingHistoryEventStatus {
  PUBLISHED = 'PUBLISHED',
  FAILED = 'FAILED',
  REJECTED = 'REJECTED',
  RETRIED = 'RETRIED',
}

export enum BillingCycle {
  FREE = 'FREE',
  MONTHLY = 'MONTHLY',
  QUARTERLY = 'QUARTERLY',
  ANNUAL = 'ANNUAL',
}

export enum SubscriptionStatus {
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
}

export enum PaymentGateway {
  RAZORPAY = 'RAZORPAY',
  STRIPE = 'STRIPE',
  MANUAL_ADMIN = 'MANUAL_ADMIN',
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  SUCCEEDED = 'SUCCEEDED',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED',
}

export enum CancellationStatus {
  REQUESTED = 'REQUESTED',
  PROCESSED = 'PROCESSED',
}

export enum RefundStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  PROCESSED = 'PROCESSED',
}

export enum TicketCategory {
  GENERAL = 'GENERAL',
  LISTING = 'LISTING',
  ACCOUNT = 'ACCOUNT',
  BILLING = 'BILLING',
  REFUND = 'REFUND',
}

export enum TicketPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
}

export enum TicketStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  CLOSED = 'CLOSED',
}

export enum TicketSenderType {
  USER = 'USER',
  SUPER_ADMIN = 'SUPER_ADMIN',
}

export enum NotificationType {
  LISTING_RESULT = 'LISTING_RESULT',
  ACCOUNT_REAUTH = 'ACCOUNT_REAUTH',
  PLAN_EXPIRY = 'PLAN_EXPIRY',
  PAYMENT = 'PAYMENT',
  SUPPORT_REPLY = 'SUPPORT_REPLY',
  PLATFORM_UPDATE = 'PLATFORM_UPDATE',
}
