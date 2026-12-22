import { randomUUID } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { gitTestEnv } from '@screen-builder/adapter-generic/git-server';
import { npmUserEnv } from '@screen-builder/adapter-generic/npm-registry';

/** 5181, or `E2E_PORT`. Never 5180, which is the developer's own server. */
const PORT = Number(process.env.E2E_PORT ?? 5181);

/**
 * The folder the test server saves screens to: a fresh temporary one holding copies of
 * `screens/login.screen.json` and `screens/shadcn-login.screen.json`, so the tests never touch the repository's `screens/`. Playwright loads
 * this config in the runner and in each worker; the worker inherits the variable the runner set.
 */
function screensDir(): string {
  const existing = process.env.E2E_SCREENS_DIR;
  if (existing) return existing;
  const dir = mkdtempSync(path.join(tmpdir(), 'screen-builder-e2e-'));
  mkdirSync(dir, { recursive: true });
  for (const file of ['login.screen.json', 'shadcn-login.screen.json']) {
    cpSync(path.resolve(import.meta.dirname, '../../screens', file), path.join(dir, file));
  }
  process.env.E2E_SCREENS_DIR = dir;
  return dir;
}

const SCREENS_DIR = screensDir();

/**
 * The user the test git server (acme-git.spec.ts) accepts. The dev server's git signs in with it through a
 * credential helper set in its environment, and an isolated git configuration: the developer's own git
 * config and credentials are never read. Generated once per run, like the screens folder.
 */
function gitLogin() {
  process.env.E2E_GIT_USER ??= 'e2e-designer';
  process.env.E2E_GIT_PASSWORD ??= `pw-${randomUUID()}`;
  return { user: process.env.E2E_GIT_USER, password: process.env.E2E_GIT_PASSWORD };
}

/** The git environment for the dev server. HOME stays: pnpm needs its store and `.npmrc`. */
function serverGitEnv(): Record<string, string> {
  const { HOME: _home, XDG_CONFIG_HOME: _xdg, ...env } = gitTestEnv(gitLogin(), '/nonexistent');
  return env;
}

/**
 * The user configuration of the dev server's pnpm: a temporary folder whose `.npmrc` the npm test
 * (acme-npm.spec.ts) fills with the `@acme` scope of its local registry and a token. Every other package
 * still comes from the default registry, and the developer's own `.npmrc` is never read.
 */
function npmHome(): string {
  const existing = process.env.E2E_NPM_HOME;
  if (existing) return existing;
  const dir = mkdtempSync(path.join(tmpdir(), 'screen-builder-e2e-npm-'));
  writeFileSync(path.join(dir, '.npmrc'), '', { mode: 0o600 });
  process.env.E2E_NPM_HOME = dir;
  return dir;
}

const NPM_HOME = npmHome();

/** End-to-end smoke test (`pnpm e2e`): its own dev server and screens folder, Chromium only. */
export default defineConfig({
  testDir: 'e2e',
  globalTeardown: './e2e/global-teardown.ts',
  retries: 0,
  // One worker: the wizard test runs pnpm install, which must not disturb the other specs' dev server
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    testIdAttribute: 'data-e2e',
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `pnpm exec vite --host 127.0.0.1 --port ${PORT} --strictPort --bypass-lock`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    env: { SCREENS_DIR, ...serverGitEnv(), ...npmUserEnv(NPM_HOME) },
  },
});
