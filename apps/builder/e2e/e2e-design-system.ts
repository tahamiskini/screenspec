import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

/** The design system the wizard test adds. Everything it writes is named after it. */
export const E2E_DESIGN_SYSTEM = 'e2e-kite';

/** The design system the acme test adds from `fixtures/acme-design-system`. */
export const E2E_ACME_DESIGN_SYSTEM = 'e2e-acme';

const E2E_NAMES = [E2E_DESIGN_SYSTEM, E2E_ACME_DESIGN_SYSTEM];

const ROOT = path.resolve(import.meta.dirname, '../../..');
const CATALOGS = path.join(ROOT, 'catalogs');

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
    removed ||= existsSync(folder) || catalogs.length > 0;
    rmSync(folder, { recursive: true, force: true });
    for (const entry of catalogs)
      rmSync(path.join(CATALOGS, entry), { recursive: true, force: true });
  }
  return { removed };
}

/**
 * Removes the test's files, then runs `pnpm install` at the repository root when the lockfile still lists
 * the folder, so `pnpm-lock.yaml` goes back to what it was before the test saved the design system.
 */
export function cleanUpE2eDesignSystem(): void {
  removeE2eFiles();
  if (!lockfileHasIt()) return;
  execFileSync('pnpm', ['install', '--prefer-offline'], { cwd: ROOT, stdio: 'inherit' });
}
