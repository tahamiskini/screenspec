/**
 * `fixtures/acme-design-system/dist/` is committed (the wizard and the tests read it), so it must never
 * drift from `src/`: rebuilding has to produce exactly the files in git (ADR 36).
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const fixture = join(import.meta.dirname, '../fixtures/acme-design-system');

/** Every file under `dir`, relative, mapped to its contents. */
function readTree(dir: string, relative = ''): Record<string, string> {
  const files: Record<string, string> = {};
  for (const entry of readdirSync(join(dir, relative), { withFileTypes: true })) {
    const path = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) Object.assign(files, readTree(dir, path));
    else files[path] = readFileSync(join(dir, path), 'utf8');
  }
  return files;
}

it('a fresh build of the acme fixture equals its committed dist/', () => {
  const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
  const out = mkdtempSync(join(tmpdir(), 'acme-dist-'));
  try {
    execFileSync(process.execPath, [tsc, '-p', 'tsconfig.build.json', '--outDir', out], {
      cwd: fixture,
      stdio: 'pipe',
    });
    cpSync(join(fixture, 'src/styles.css'), join(out, 'styles.css'));
    expect(readTree(out)).toEqual(readTree(join(fixture, 'dist')));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}, 60_000);
