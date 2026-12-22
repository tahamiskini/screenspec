import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

/** The design system the wizard test adds. Everything it writes is named after it. */
export const E2E_DESIGN_SYSTEM = 'e2e-kite';

/** The design system the acme test adds from `fixtures/acme-design-system`. */
export const E2E_ACME_DESIGN_SYSTEM = 'e2e-acme';

/** The design system the git test adds from a local git server (ADR 36 decision 4). */
export const E2E_ACME_GIT_DESIGN_SYSTEM = 'e2e-acme-git';

/** The design system the MUI test installs from npm (`MUI_E2E=1`, needs the network). */
export const E2E_MUI_DESIGN_SYSTEM = 'e2e-mui';

const E2E_NAMES = [
  E2E_DESIGN_SYSTEM,
  E2E_ACME_DESIGN_SYSTEM,
  E2E_ACME_GIT_DESIGN_SYSTEM,
  E2E_MUI_DESIGN_SYSTEM,
];

const ROOT = path.resolve(import.meta.dirname, '../../..');
const CATALOGS = path.join(ROOT, 'catalogs');
const SOURCES = path.join(ROOT, '.screen-builder/sources');

/** Whether the pnpm lockfile still has an importer for one of the tests' design system folders. */
function lockfileHasIt(): boolean {
  const lockfile = readFileSync(path.join(ROOT, 'pnpm-lock.yaml'), 'utf8');
  return E2E_NAMES.some((name) => lockfile.includes(`design-systems/${name}:`));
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
    for (const entry of clones) rmSync(path.join(SOURCES, entry), { recursive: true, force: true });
    for (const entry of catalogs)
      rmSync(path.join(CATALOGS, entry), { recursive: true, force: true });
  }
  return { removed };
}

/** Removes `.screen-builder/` when the tests were the only thing in it. */
function removeEmptySources(): void {
  if (existsSync(SOURCES) && readdirSync(SOURCES).length === 0) {
    rmSync(path.join(ROOT, '.screen-builder'), { recursive: true, force: true });
  }
}

/**
 * Removes the test's files, then runs `pnpm install` at the repository root when the lockfile still lists
 * the folder, so `pnpm-lock.yaml` goes back to what it was before the test saved the design system.
 */
export function cleanUpE2eDesignSystem(): void {
  removeE2eFiles();
  removeEmptySources();
  if (!lockfileHasIt()) return;
  execFileSync('pnpm', ['install', '--prefer-offline'], { cwd: ROOT, stdio: 'inherit' });
}
