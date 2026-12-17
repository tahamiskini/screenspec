import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';

/** The design system the wizard test adds. Everything it writes is named after it. */
export const E2E_DESIGN_SYSTEM = 'e2e-kite';

const ROOT = path.resolve(import.meta.dirname, '../../..');
const FOLDER = path.join(ROOT, 'design-systems', E2E_DESIGN_SYSTEM);
const CATALOGS = path.join(ROOT, 'catalogs');

/** Whether the pnpm lockfile still has an importer for the test's design system folder. */
function lockfileHasIt(): boolean {
  return readFileSync(path.join(ROOT, 'pnpm-lock.yaml'), 'utf8').includes(
    `design-systems/${E2E_DESIGN_SYSTEM}:`,
  );
}

/**
 * Deletes `design-systems/e2e-kite/` and every `catalogs/e2e-kite@*`, the only things the wizard test
 * writes outside the temporary screens folder. Safe to run when there is nothing to delete.
 */
export function removeE2eFiles(): { removed: boolean } {
  const catalogs = existsSync(CATALOGS)
    ? readdirSync(CATALOGS).filter((entry) => entry.startsWith(`${E2E_DESIGN_SYSTEM}@`))
    : [];
  const removed = existsSync(FOLDER) || catalogs.length > 0;
  rmSync(FOLDER, { recursive: true, force: true });
  for (const entry of catalogs)
    rmSync(path.join(CATALOGS, entry), { recursive: true, force: true });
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
