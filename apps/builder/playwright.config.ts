import { cpSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const PORT = 5181;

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
    env: { SCREENS_DIR },
  },
});
