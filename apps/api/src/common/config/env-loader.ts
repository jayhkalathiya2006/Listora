import * as fs from 'node:fs';
import * as path from 'node:path';

function parseEnvContent(content: string): Record<string, string> {
  const parsed: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }
    parsed[key] = value;
  }
  return parsed;
}

function findWorkspaceRoot(): string {
  const candidates = [process.cwd(), __dirname];
  for (const start of candidates) {
    let current = path.resolve(start);
    for (let depth = 0; depth < 8; depth++) {
      const hasWorkspaceMarker =
        fs.existsSync(path.join(current, 'apps', 'api')) &&
        fs.existsSync(path.join(current, 'package.json'));
      if (hasWorkspaceMarker) {
        return current;
      }
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }
  return process.cwd();
}

export interface WorkspaceEnvOptions {
  rootDir?: string;
}

/**
 * Loads root `.env` and `apps/api/.env` deterministically without letting an empty
 * placeholder line (`KEY=`) in one file shadow a real value in the other file, while
 * preserving any non-empty OS/process environment variables already present.
 */
export function loadWorkspaceEnvironment(
  options: WorkspaceEnvOptions = {},
): Record<string, string> {
  const rootDir = options.rootDir || findWorkspaceRoot();
  const rootEnvPath = path.join(rootDir, '.env');
  const apiEnvPath = path.join(rootDir, 'apps', 'api', '.env');

  // Load lower-priority root `.env` first, then overlay `apps/api/.env`.
  const mergedFromFiles: Record<string, string> = {};
  for (const filePath of [rootEnvPath, apiEnvPath]) {
    if (!fs.existsSync(filePath)) continue;
    const parsed = parseEnvContent(fs.readFileSync(filePath, 'utf8'));
    for (const [key, val] of Object.entries(parsed)) {
      const hasNonEmptyNew = val.trim().length > 0;
      const hasExisting = Object.prototype.hasOwnProperty.call(mergedFromFiles, key);
      const hasNonEmptyExisting = hasExisting && mergedFromFiles[key].trim().length > 0;

      // Never allow an empty value in a higher-priority file to wipe out a non-empty value.
      if (hasNonEmptyNew || !hasNonEmptyExisting) {
        mergedFromFiles[key] = val;
      }
    }
  }

  for (const [key, val] of Object.entries(mergedFromFiles)) {
    const existing = process.env[key];
    const hasNonEmptyProcessVal = typeof existing === 'string' && existing.trim().length > 0;
    if (!hasNonEmptyProcessVal && (existing === undefined || val.trim().length > 0)) {
      process.env[key] = val;
    }
  }

  return mergedFromFiles;
}

export function workspaceEnvConfig(): Record<string, unknown> {
  return loadWorkspaceEnvironment();
}
