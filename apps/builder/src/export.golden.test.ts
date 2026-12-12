/**
 * The TSX export of every saved screen, with the real component map of the design system it names. The golden files sit in this
 * package's `src`, so the builder's typecheck compiles them against the real components: an export that doesn't compile
 * fails `pnpm check`.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { type Spec, toTsx, validate } from '@screen-builder/spec';
import { describe, expect, it } from 'vitest';
import * as mantine from './testing/mantine.ts';
import * as shadcn from './testing/shadcn.ts';

const SCREENS = path.resolve(import.meta.dirname, '../../../screens');
const SUFFIX = '.screen.json';

/** The catalog and component map of each design system that has saved screens. */
const designSystems: Record<string, Pick<typeof mantine, 'catalog' | 'componentMap'>> = {
  mantine,
  shadcn,
};

const screens = readdirSync(SCREENS)
  .filter((file) => file.endsWith(SUFFIX))
  .sort()
  .map((file) => file.slice(0, -SUFFIX.length));

describe('TSX export of saved screens (golden)', () => {
  it.each(screens)('%s', async (name) => {
    const spec = JSON.parse(readFileSync(path.join(SCREENS, `${name}${SUFFIX}`), 'utf8')) as Spec;
    const design = designSystems[spec.designSystem.name];
    if (!design) throw new Error(`No test design system for ${spec.designSystem.name}`);
    expect(validate(spec, design.catalog)).toEqual([]);
    await expect(toTsx(spec, design.componentMap.components)).toMatchFileSnapshot(
      `./__golden__/tsx/${name}.tsx`,
    );
  });
});
