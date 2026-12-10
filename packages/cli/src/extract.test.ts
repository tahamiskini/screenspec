import { readFileSync } from 'node:fs';
import path from 'node:path';
import { stableStringify, summarize } from '@screen-builder/catalog';
import { beforeAll, describe, expect, it } from 'vitest';
import { catalogFolder, type ExtractOutput, runExtract } from './extract.ts';
import { SOURCES } from './sources.ts';

const CATALOGS = path.join(import.meta.dirname, '../../../catalogs');
const STALE = 'Committed catalog is out of date. Run `pnpm extract` and review the diff.';

describe.each(Object.entries(SOURCES))('%s', (_name, source) => {
  let output: ExtractOutput;
  let folder: string;

  beforeAll(() => {
    output = runExtract(source);
    folder = path.join(CATALOGS, catalogFolder(output));
  }, 30_000);

  it('has a clean curation report', () => {
    expect(output.report.unused).toEqual([]);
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
