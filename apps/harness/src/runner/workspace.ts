import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { TEMPLATES_DIR } from './paths.ts';

/** The template folder for a design system, or `undefined` when the harness has none for it. */
export function templateFor(
  designSystem: string,
  templatesDir = TEMPLATES_DIR,
): string | undefined {
  const folder = path.join(templatesDir, designSystem);
  return existsSync(path.join(folder, 'package.json')) ? folder : undefined;
}

/**
 * Copies a template (without `node_modules` and `dist`) to a fresh folder under the system's temporary
 * folder, outside the repository so pnpm doesn't see a workspace, and links its installed `node_modules`.
 * Returns the new folder.
 */
export async function createWorkspace(template: string, parent = os.tmpdir()): Promise<string> {
  const modules = path.join(template, 'node_modules');
  if (!existsSync(modules)) {
    throw new Error(
      `${template} has no node_modules. Run \`pnpm install\` in the repository root.`,
    );
  }
  await mkdir(parent, { recursive: true });
  const dir = await mkdtemp(path.join(parent, 'harness-run-'));
  await cp(template, dir, {
    recursive: true,
    filter: (source) => !['node_modules', 'dist'].includes(path.basename(source)),
  });
  await symlink(modules, path.join(dir, 'node_modules'), 'dir');
  return dir;
}

/** Deletes a folder made by {@link createWorkspace}. The link inside goes, the template's modules stay. */
export async function removeWorkspace(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true });
}
