# Marketplace Integrations — Developer Approval & Credential Guide

This document defines the official API access, developer registration, approval requirements, OAuth flows, and server environment variables required to connect **live** seller accounts in Module 4.

> **Security Rule:** Sellers never enter their Amazon, Flipkart, Meesho, or Shopify login passwords into this platform. All OAuth tokens and partner API credentials are encrypted server-side using `AES-256-GCM` (`CryptoService`).

---

## 1. Amazon Selling Partner API (SP-API)

- **Auth Flow:** Login with Amazon (LWA) OAuth 2.0 (`authorization_code` + `refresh_token`)
- **Developer Portal & Approval Requirements:**
  1. Register as a developer in **Amazon Seller Central Developer Central**.
  2. Create an SP-API Application requesting **Product Listing** and **Seller Insights** roles.
  3. Complete Amazon SP-API security/data-protection assessment and obtain app approval.
  4. Configure the OAuth Redirect URI in Amazon Developer Central to match `AMAZON_SP_REDIRECT_URI`.
- **Health Check Endpoint:** `GET {AMAZON_SP_API_ENDPOINT}/sellers/v1/marketplaceParticipations`
- **Token Refresh:** Automatic via `POST https://api.amazon.com/auth/o2/token` (`grant_type=refresh_token`)
- **Required `.env` Variables:**
  - `AMAZON_SP_APP_ID`
  - `AMAZON_LWA_CLIENT_ID`
  - `AMAZON_LWA_CLIENT_SECRET`
  - `AMAZON_SP_REDIRECT_URI` (default `http://localhost:4000/api/v1/seller-accounts/oauth/AMAZON/callback`)
  - `AMAZON_SP_API_ENDPOINT` (e.g. `https://sellingpartnerapi-eu.amazon.com` for India/EU)
  - `AMAZON_SELLER_CENTRAL_URL` (e.g. `https://sellercentral.amazon.in`)

---

## 2. Flipkart Seller API

- **Auth Flow:** Flipkart OAuth 2.0 (`authorization_code` + HTTP Basic client auth + `refresh_token`)
- **Developer Portal & Approval Requirements:**
  1. Register an application in the **Flipkart Seller Hub API / Partner Portal**.
  2. Request approval for `Seller_Api` OAuth scope and Listings API v3.
  3. Register the callback URL matching `FLIPKART_REDIRECT_URI`.
- **Health Check Endpoint:** `GET {FLIPKART_API_BASE_URL}/v1/profile`
- **Token Refresh:** Automatic via `POST {FLIPKART_AUTH_BASE_URL}/oauth-service/oauth/token` (`grant_type=refresh_token`)
- **Required `.env` Variables:**
  - `FLIPKART_CLIENT_ID`
  - `FLIPKART_CLIENT_SECRET`
  - `FLIPKART_REDIRECT_URI` (default `http://localhost:4000/api/v1/seller-accounts/oauth/FLIPKART/callback`)
  - `FLIPKART_AUTH_BASE_URL`
  - `FLIPKART_API_BASE_URL`

---

## 3. Shopify Admin API

- **Auth Flow:** Shopify Per-Store OAuth 2.0 + HMAC-SHA256 Callback Verification
- **Developer Portal & Approval Requirements:**
  1. Create an App in the **Shopify Partners** dashboard.
  2. Configure allowed redirect URL to match `SHOPIFY_REDIRECT_URI`.
  3. Request scopes: `read_products,write_products,write_inventory`.
- **Security Controls Enforced:**
  - Store domain validated against `^[a-zA-Z0-9][a-zA-Z0-9-]*\.myshopify\.com$`.
  - Callback `hmac` signature verified via `crypto.timingSafeEqual` using `SHOPIFY_CLIENT_SECRET`.
- **Health Check Endpoint:** `GET https://{shop}/admin/api/{SHOPIFY_API_VERSION}/shop.json`
- **Required `.env` Variables:**
  - `SHOPIFY_CLIENT_ID`
  - `SHOPIFY_CLIENT_SECRET`
  - `SHOPIFY_REDIRECT_URI` (default `http://localhost:4000/api/v1/seller-accounts/oauth/SHOPIFY/callback`)
  - `SHOPIFY_API_VERSION` (e.g. `2025-01`)

---

## 4. Meesho Supplier Panel — Integration Pending

- **Connection Status:** **Integration Pending** (`INTEGRATION_PENDING`)
- **Reason:** Meesho does not currently provide an open approved self-serve OAuth 2.0 integration for third-party seller connections.
- **Behavior:** Under Option A (One-Click OAuth Connection), Meesho displays **"Integration Pending"** in the Seller Accounts UI and never requests manual API keys, seller passwords, or simulates a connected account.
- **Future Activation Requirements:** Official Meesho Partner Onboarding approval + `MEESHO_PARTNER_ID`, `MEESHO_CLIENT_ID`, `MEESHO_CLIENT_SECRET`, and `MEESHO_API_BASE_URL` when an OAuth or partner grant flow is enabled.
