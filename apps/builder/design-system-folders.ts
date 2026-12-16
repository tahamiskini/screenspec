import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * The library folders of the design systems found under `<root>/design-systems/*\/design-system.json`
 * whose source is a folder (ADR 34), as absolute paths. Vite must be allowed to serve files from them
 * (`server.fs.allow`). A file that can't be read or has no folder source is skipped: the CLI's check
 * reports those.
 */
export function folderSourcePaths(root: string): string[] {
  const folder = path.join(root, 'design-systems');
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(folder, entry.name, 'design-system.json');
    if (!entry.isDirectory() || !existsSync(file)) return [];
    try {
      const { source } = JSON.parse(readFileSync(file, 'utf8')) as {
        source?: { kind?: unknown; path?: unknown };
      };
      return source?.kind === 'folder' && typeof source.path === 'string' && source.path !== ''
        ? [path.resolve(folder, entry.name, source.path)]
        : [];
    } catch {
      return [];
    }
  });
}
