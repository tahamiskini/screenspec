import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { stableStringify, summarize } from '@screen-builder/catalog';
import type { StorybookResult } from '@screen-builder/storybook-source';
import { beforeAll, describe, expect, it } from 'vitest';
import { catalogFolder, type ExtractOutput, runExtract } from './extract.ts';
import { SOURCES } from './sources.ts';
import { INDEX_FILE, loadStorybook } from './storybook.ts';

const CATALOGS = path.join(import.meta.dirname, '../../../catalogs');
const STALE = 'Committed catalog is out of date. Run `pnpm extract` and review the diff.';

/** Writes a fresh `index.json` for a Storybook project, so the test never reads a stale one. */
function indexStorybook(dir: string): void {
  const bin = path.join(dir, 'node_modules/.bin/storybook');
  // Not there in a fresh clone, and Storybook doesn't make it
  mkdirSync(path.join(dir, path.dirname(INDEX_FILE)), { recursive: true });
  execFileSync(bin, ['index', '-o', INDEX_FILE], { cwd: dir, stdio: 'ignore' });
}

describe.each(Object.entries(SOURCES))('%s', (_name, { source, storybook: dir }) => {
  let output: ExtractOutput;
  let folder: string;

  beforeAll(() => {
    let storybook: StorybookResult | undefined;
    if (dir) {
      indexStorybook(dir);
      const loaded = loadStorybook(dir);
      if (!loaded.ok) throw new Error(loaded.error);
      storybook = loaded.value;
    }
    const result = runExtract(source, storybook);
    if (!result.ok) throw new Error(result.error);
    output = result.value;
    folder = path.join(CATALOGS, catalogFolder(output));
  }, 60_000);

  it('has a clean curation report', () => {
    expect(output.report.unused).toEqual([]);
  });

  it('has story examples the catalog allows', () => {
    expect(output.exampleIssues).toEqual([]);
  });

  it('matches the committed catalog.json', () => {
    const committed = readFileSync(path.join(folder, 'catalog.json'), 'utf8');
    expect(stableStringify(output.catalog), STALE).toBe(committed);
  });

  it('matches the committed raw.json', () => {
    const committed = readFileSync(path.join(folder, 'raw.json'), 'utf8');
    expect(stableStringify(summarize(output.raw)), STALE).toBe(committed);
  });
});
