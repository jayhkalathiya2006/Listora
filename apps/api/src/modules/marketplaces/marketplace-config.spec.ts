import { BadRequestException } from '@nestjs/common';
import { AccountEnvironmentMode, MarketplaceCode } from '@prisma/client';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { loadWorkspaceEnvironment } from '../../common/config/env-loader';
import { AmazonAdapter } from './adapters/amazon.adapter';
import { FlipkartAdapter } from './adapters/flipkart.adapter';
import { MeeshoAdapter } from './adapters/meesho.adapter';
import { ShopifyAdapter } from './adapters/shopify.adapter';

describe('Marketplace Integration Config & Env Loader', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('prevents empty placeholders in apps/api/.env from shadowing non-empty root .env values', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'listing-env-test-'));
    try {
      fs.mkdirSync(path.join(tmpRoot, 'apps', 'api'), { recursive: true });
      fs.writeFileSync(
        path.join(tmpRoot, '.env'),
        'AMAZON_LWA_CLIENT_ID=amzn1.application-oa2-client.fromroot\nFLIPKART_CLIENT_ID=fk_root_val\n',
      );
      fs.writeFileSync(
        path.join(tmpRoot, 'apps', 'api', '.env'),
        'AMAZON_LWA_CLIENT_ID=\nFLIPKART_CLIENT_ID=fk_api_override\n',
      );
      delete process.env.AMAZON_LWA_CLIENT_ID;
      delete process.env.FLIPKART_CLIENT_ID;

      loadWorkspaceEnvironment({ rootDir: tmpRoot });

      expect(process.env.AMAZON_LWA_CLIENT_ID).toBe('amzn1.application-oa2-client.fromroot');
      expect(process.env.FLIPKART_CLIENT_ID).toBe('fk_api_override');
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('rejects placeholder secrets and mismatched redirect URIs on Flipkart and Shopify without exposing values', () => {
    process.env.MARKETPLACE_MODE = 'sandbox';
    process.env.FLIPKART_CLIENT_ID = 'your_flipkart_client_id';
    process.env.FLIPKART_CLIENT_SECRET = 'fk_real_looking_secret_value';
    process.env.FLIPKART_REDIRECT_URI = 'http://localhost:4000/wrong/callback/path';

    const fkCaps = new FlipkartAdapter().getIntegrationCapabilities();
    expect(fkCaps.liveConfigured).toBe(false);
    expect(fkCaps.integrationStatus).toBe('CONFIGURATION_REQUIRED');
    expect(fkCaps.environmentMode).toBe(AccountEnvironmentMode.SANDBOX);
    expect(fkCaps.missingCredentials).toEqual(['FLIPKART_CLIENT_ID', 'FLIPKART_REDIRECT_URI']);
    expect(fkCaps.expectedCallbackPath).toBe('/api/v1/seller-accounts/oauth/FLIPKART/callback');
    expect(JSON.stringify(fkCaps)).not.toContain('fk_real_looking_secret_value');
    expect(JSON.stringify(fkCaps)).not.toContain('your_flipkart_client_id');

    process.env.SHOPIFY_CLIENT_ID = '<shopify_client>';
    process.env.SHOPIFY_CLIENT_SECRET = 'shp_secret_never_exposed';
    process.env.SHOPIFY_REDIRECT_URI = 'not-a-valid-url';

    const shpAdapter = new ShopifyAdapter();
    const shpCaps = shpAdapter.getIntegrationCapabilities();
    expect(shpCaps.liveConfigured).toBe(false);
    expect(shpCaps.missingCredentials).toEqual(['SHOPIFY_CLIENT_ID', 'SHOPIFY_REDIRECT_URI']);
    expect(shpCaps.expectedCallbackPath).toBe('/api/v1/seller-accounts/oauth/SHOPIFY/callback');
    expect(JSON.stringify(shpCaps)).not.toContain('shp_secret_never_exposed');
    expect(shpAdapter.verifyCallbackSignature({ shop: 'demo.myshopify.com', hmac: 'zzzz' })).toBe(
      false,
    );
  });

  it('rejects wrong Amazon redirect URI paths and keeps Sandbox mode explicit when valid', () => {
    process.env.MARKETPLACE_MODE = 'sandbox';
    process.env.AMAZON_SP_APP_ID = 'amzn1.sp.solution.3438d378-f89e-4bde-8155-db4b05936df7';
    process.env.AMAZON_LWA_CLIENT_ID = 'amzn1.application-oa2-client.valid123';
    process.env.AMAZON_LWA_CLIENT_SECRET = 'amzn1.oa2-cs.v1.secret123';
    process.env.AMAZON_SP_REDIRECT_URI = 'http://localhost:3001/api/marketplaces/amazon/callback';

    const amz = new AmazonAdapter();
    const badCaps = amz.getIntegrationCapabilities();
    expect(badCaps.liveConfigured).toBe(false);
    expect(badCaps.missingCredentials).toEqual(['AMAZON_SP_REDIRECT_URI']);
    expect(amz.getOAuthAuthorizationUrl('state-1')).toBeNull();

    process.env.AMAZON_SP_REDIRECT_URI =
      'http://localhost:4000/api/v1/seller-accounts/oauth/AMAZON/callback';
    const okCaps = amz.getIntegrationCapabilities();
    expect(okCaps.liveConfigured).toBe(true);
    expect(okCaps.integrationStatus).toBe('READY');
    expect(okCaps.environmentMode).toBe(AccountEnvironmentMode.SANDBOX);
    const url = amz.getOAuthAuthorizationUrl('state-1');
    expect(url).toContain('version=beta');
    expect(url).toContain(
      encodeURIComponent('http://localhost:4000/api/v1/seller-accounts/oauth/AMAZON/callback'),
    );
  });

  it('keeps Meesho permanently in INTEGRATION_PENDING and rejects invalid shop domains on Shopify', () => {
    const meesho = new MeeshoAdapter();
    const meeshoCaps = meesho.getIntegrationCapabilities();
    expect(meeshoCaps.integrationStatus).toBe('INTEGRATION_PENDING');
    expect(meeshoCaps.oauthAvailable).toBe(false);
    expect(meeshoCaps.liveConfigured).toBe(false);
    expect(meesho.getOAuthAuthorizationUrl()).toBeNull();

    expect(() => ShopifyAdapter.normalizeAndValidateShopDomain('evil.com')).toThrow(
      BadRequestException,
    );
  });
});
