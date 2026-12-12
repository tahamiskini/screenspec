/**
 * The TSX export of every saved screen, with the real Mantine component map. The golden files sit in this
 * package's `src`, so the builder's typecheck compiles them against Mantine: an export that doesn't compile
 * fails `pnpm check`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { type Spec, toTsx, validate } from '@screen-builder/spec';
import { describe, expect, it } from 'vitest';
import { catalog, componentMap } from './testing/mantine.ts';

const SCREENS = path.resolve(import.meta.dirname, '../../../screens');
const SUFFIX = '.screen.json';

const screens = readdirSync(SCREENS)
  .filter((file) => file.endsWith(SUFFIX))
  .sort()
  .map((file) => file.slice(0, -SUFFIX.length));

describe('TSX export of saved screens (golden)', () => {
  it.each(screens)('%s', async (name) => {
    const spec = JSON.parse(readFileSync(path.join(SCREENS, `${name}${SUFFIX}`), 'utf8')) as Spec;
    expect(validate(spec, catalog)).toEqual([]);
    await expect(toTsx(spec, componentMap.components)).toMatchFileSnapshot(
      `./__golden__/tsx/${name}.tsx`,
    );
  });
});
