import { AccountEnvironmentMode, MarketplaceCode } from '@prisma/client';

export function getExpectedOAuthCallbackPath(code: MarketplaceCode): string {
  return `/api/v1/seller-accounts/oauth/${code}/callback`;
}

export function getCurrentMarketplaceEnvironmentMode(): AccountEnvironmentMode {
  return process.env.MARKETPLACE_MODE?.trim().toLowerCase() === 'live'
    ? AccountEnvironmentMode.LIVE
    : AccountEnvironmentMode.SANDBOX;
}

/**
 * Validates that an environment variable contains a non-empty, ASCII-only,
 * non-template value before treating a marketplace OAuth integration as ready.
 */
export function isValidConfiguredEnvValue(value?: string): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  // Reject non-ASCII or common template placeholders (e.g. Gujarati "તમારો_...", "your_...", "<...>")
  if (/[^\x20-\x7E]/.test(trimmed)) return false;
  if (/^(your_|replace_with_|placeholder|<|changeme|todo)/i.test(trimmed)) return false;
  return true;
}

export function validateOAuthRedirectUri(
  value: string | undefined,
  code: MarketplaceCode,
): { valid: boolean; reason?: string } {
  if (!isValidConfiguredEnvValue(value)) {
    return { valid: false, reason: 'missing or placeholder value' };
  }

  const trimmed = value!.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'must be a valid http(s) URL' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, reason: 'must use http:// or https://' };
  }

  const expectedPath = getExpectedOAuthCallbackPath(code);
  const actualPath = parsed.pathname.replace(/\/$/, '');
  if (actualPath !== expectedPath) {
    return {
      valid: false,
      reason: `callback path must be ${expectedPath}`,
    };
  }

  return { valid: true };
}

export interface OAuthConfigEvaluation {
  environmentMode: AccountEnvironmentMode;
  expectedCallbackPath: string;
  missingCredentials: string[];
  configurationIssues: string[];
  liveConfigured: boolean;
}

export function evaluateOAuthEnvConfig(params: {
  code: MarketplaceCode;
  requiredEnvVars: string[];
  redirectUriVar?: string;
}): OAuthConfigEvaluation {
  const expectedCallbackPath = getExpectedOAuthCallbackPath(params.code);
  const environmentMode = getCurrentMarketplaceEnvironmentMode();
  const missingCredentials: string[] = [];
  const configurationIssues: string[] = [];

  for (const key of params.requiredEnvVars) {
    const rawValue = process.env[key];
    if (params.redirectUriVar && key === params.redirectUriVar) {
      const check = validateOAuthRedirectUri(rawValue, params.code);
      if (!check.valid) {
        missingCredentials.push(key);
        configurationIssues.push(`${key}: ${check.reason}`);
      }
      continue;
    }

    if (!isValidConfiguredEnvValue(rawValue)) {
      missingCredentials.push(key);
      const hasRaw = Boolean(rawValue && rawValue.trim().length > 0);
      configurationIssues.push(
        hasRaw
          ? `${key}: placeholder or non-ASCII value must be replaced on server`
          : `${key}: missing on server`,
      );
    }
  }

  return {
    environmentMode,
    expectedCallbackPath,
    missingCredentials,
    configurationIssues,
    liveConfigured: missingCredentials.length === 0,
  };
}
