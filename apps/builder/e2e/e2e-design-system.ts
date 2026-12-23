import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, type Page } from '@playwright/test';

/** The design system the wizard test adds. Everything it writes is named after it. */
export const E2E_DESIGN_SYSTEM = 'e2e-kite';

/** The design system the acme test adds from `fixtures/acme-design-system`. */
export const E2E_ACME_DESIGN_SYSTEM = 'e2e-acme';

/** The design system the git test adds from a local git server (ADR 36 decision 4). */
export const E2E_ACME_GIT_DESIGN_SYSTEM = 'e2e-acme-git';

/** The design system the npm test installs from a private registry on this machine (ADR 36 decision 3). */
export const E2E_ACME_NPM_DESIGN_SYSTEM = 'e2e-acme-npm';

/** The design system the MUI test installs from npm (`MUI_E2E=1`, needs the network). */
export const E2E_MUI_DESIGN_SYSTEM = 'e2e-mui';

const E2E_NAMES = [
  E2E_DESIGN_SYSTEM,
  E2E_ACME_DESIGN_SYSTEM,
  E2E_ACME_GIT_DESIGN_SYSTEM,
  E2E_ACME_NPM_DESIGN_SYSTEM,
  E2E_MUI_DESIGN_SYSTEM,
];

const ROOT = path.resolve(import.meta.dirname, '../../..');
const CATALOGS = path.join(ROOT, 'catalogs');
const SOURCES = path.join(ROOT, '.screen-builder/sources');
const SNAPSHOTS = path.join(ROOT, '.screen-builder/snapshots');

/** Whether the pnpm lockfile still has an importer for one of the tests' design system folders. */
function lockfileHasIt(names: readonly string[]): boolean {
  const lockfile = readFileSync(path.join(ROOT, 'pnpm-lock.yaml'), 'utf8');
  return names.some((name) => lockfile.includes(`design-systems/${name}:`));
}

/**
 * Deletes `design-systems/<name>/` and every `catalogs/<name>@*` for the given test design systems (all of
 * them by default), the only things the wizard tests write outside the temporary screens folder. Safe to
 * run when there is nothing to delete.
 */
export function removeE2eFiles(names: readonly string[] = E2E_NAMES): { removed: boolean } {
  let removed = false;
  for (const name of names) {
    const folder = path.join(ROOT, 'design-systems', name);
    const catalogs = existsSync(CATALOGS)
      ? readdirSync(CATALOGS).filter((entry) => entry.startsWith(`${name}@`))
      : [];
    // A git source's clone, its staged upgrade (`<name>.next`) and any scratch folder next to them
    const clones = existsSync(SOURCES)
      ? readdirSync(SOURCES).filter((entry) => entry === name || entry.startsWith(`${name}.`))
      : [];
    removed ||= existsSync(folder) || catalogs.length > 0 || clones.length > 0;
    rmSync(folder, { recursive: true, force: true });
    // An npm install that was neither saved nor cancelled: its copy of the lockfile
    rmSync(path.join(SNAPSHOTS, name), { recursive: true, force: true });
    for (const entry of clones) rmSync(path.join(SOURCES, entry), { recursive: true, force: true });
    for (const entry of catalogs)
      rmSync(path.join(CATALOGS, entry), { recursive: true, force: true });
  }
  return { removed };
}

/** Removes `.screen-builder/` when the tests were the only thing in it. */
function removeEmptySources(): void {
  const empty = (folder: string) => !existsSync(folder) || readdirSync(folder).length === 0;
  if (existsSync(path.join(ROOT, '.screen-builder')) && empty(SOURCES) && empty(SNAPSHOTS)) {
    rmSync(path.join(ROOT, '.screen-builder'), { recursive: true, force: true });
  }
}

/**
 * The lockfile without the npm test's folder and without `@acme/design-system` from a registry (the
 * repository itself only links its fixture, so such an entry is the test's). pnpm can't be left to prune
 * them: it first checks every entry of the old lockfile against the registry, which is gone by then, so an
 * interrupted run would fail here once pnpm has forgotten that it already checked that lockfile.
 */
export function withoutTestRegistry(lockfile: string): string {
  // pnpm separates the entries of `importers`, `packages` and `snapshots` with a blank line
  return lockfile
    .split('\n\n')
    .filter(
      (entry) =>
        !entry.startsWith(`  design-systems/${E2E_ACME_NPM_DESIGN_SYSTEM}:`) &&
        !entry.startsWith("  '@acme/design-system@"),
    )
    .join('\n\n');
}

/**
 * Removes the test's files, then runs `pnpm install` at the repository root when the lockfile still lists
 * the folder, so `pnpm-lock.yaml` goes back to what it was before the test saved the design system. All
 * the test design systems by default.
 */
export function cleanUpE2eDesignSystem(names: readonly string[] = E2E_NAMES): void {
  removeE2eFiles(names);
  removeEmptySources();
  if (!lockfileHasIt(names)) return;
  if (names.includes(E2E_ACME_NPM_DESIGN_SYSTEM)) {
    const lockfile = path.join(ROOT, 'pnpm-lock.yaml');
    writeFileSync(lockfile, withoutTestRegistry(readFileSync(lockfile, 'utf8')));
  }
  execFileSync('pnpm', ['install', '--no-frozen-lockfile', '--prefer-offline'], {
    cwd: ROOT,
    stdio: 'inherit',
  });
}

/**
 * Saves the account screen for `name`@`version` and opens it: its badges must be drawn by the code of
 * acme `release`, not by what the running dev server loaded before an upgrade.
 */
export async function expectDrawnByAcme(
  page: Page,
  name: string,
  version: string,
  release: '1.0.0' | '1.1.0',
): Promise<void> {
  const spec = JSON.parse(
    readFileSync(path.join(ROOT, 'fixtures/screens/acme-account.screen.json'), 'utf8'),
  );
  const screen = `${name}-release`;
  writeFileSync(
    path.join(process.env.E2E_SCREENS_DIR ?? '', `${screen}.screen.json`),
    `${JSON.stringify({ ...spec, designSystem: { name, version } }, null, 2)}\n`,
  );
  await page.goto(`/view/${screen}`);
  const badge = page.getByText('Team plan', { exact: true });
  await expect(badge).toBeVisible({ timeout: 15_000 });
  // 1.0.0 has no such attribute
  expect(await badge.getAttribute('data-acme-release')).toBe(release === '1.1.0' ? release : null);
}
