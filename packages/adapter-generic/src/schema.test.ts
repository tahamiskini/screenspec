import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DesignSystemFile } from '@screen-builder/catalog';
import { afterAll, describe, expect, expectTypeOf, it } from 'vitest';
import type { z } from 'zod';
import { readDesignSystem } from './library.ts';
import { type designSystemSchema, parseDesignSystem } from './schema.ts';
import { kite } from './testing/kite.ts';

type DeepMutable<T> = T extends readonly (infer Item)[]
  ? DeepMutable<Item>[]
  : T extends object
    ? { -readonly [Key in keyof T]: DeepMutable<T[Key]> }
    : T;

describe('designSystemSchema', () => {
  it('has the same shape as DesignSystemFile, so the two cannot drift', () => {
    expectTypeOf<DeepMutable<z.infer<typeof designSystemSchema>>>().toEqualTypeOf<
      DeepMutable<DesignSystemFile>
    >();
  });

  it('accepts listed as a boolean and nothing else', () => {
    expect(parseDesignSystem({ ...kite, listed: false })).toMatchObject({ ok: true });
    const result = parseDesignSystem({ ...kite, listed: 'no' });
    expect(result.ok ? '' : result.error).toContain('listed');
  });

  it('accepts a spacing component that counts in theme units, and refuses a unit of zero', () => {
    const spacing = (gapUnit: number) => ({
      ...kite,
      spacing: { kind: 'component', import: { name: 'Stack' }, gap: 'spacing', gapUnit },
    });
    expect(parseDesignSystem(spacing(8))).toMatchObject({ ok: true });
    const result = parseDesignSystem(spacing(0));
    expect(result.ok ? '' : result.error).toContain('gapUnit');
  });

  it('accepts the fixture and returns it unchanged', () => {
    expect(parseDesignSystem(kite)).toEqual({ ok: true, value: kite });
  });

  const withFile = (change: (file: Record<string, unknown>) => void) => {
    const copy = JSON.parse(JSON.stringify(kite)) as Record<string, unknown>;
    change(copy);
    return copy;
  };

  it.each<[string, unknown, string]>([
    ['a non-object', 'nope', 'Invalid input'],
    [
      'an unknown top-level key',
      withFile((file) => {
        file.extra = 1;
      }),
      'Unrecognized key',
    ],
    [
      'a bad component name',
      withFile((file) => {
        (file.components as { name: string }[])[1] = { name: 'not valid' } as never;
      }),
      'components[1].name',
    ],
    [
      'a bad import kind',
      withFile((file) => {
        (file.components as { import: Record<string, string> }[])[0] = {
          import: { name: 'A', kind: 'star' },
        } as never;
      }),
      'components[0].import.kind',
    ],
    [
      'an npm source without a version',
      withFile((file) => {
        file.source = { kind: 'npm', package: 'kite-ui' };
      }),
      'source.version',
    ],
    [
      'a spacing component without a gap prop',
      withFile((file) => {
        file.spacing = { kind: 'component', import: { name: 'Stack' } };
      }),
      'spacing.gap',
    ],
    [
      'a starter prop that is not a plain value',
      withFile((file) => {
        (file.components as unknown[])[0] = {
          name: 'A',
          import: { name: 'A' },
          starter: { props: { a: { b: 1 } } },
        };
      }),
      'components[0].starter',
    ],
  ])('rejects %s, naming the field', (_label, input, expected) => {
    const result = parseDesignSystem(input);
    expect(result.ok).toBe(false);
    expect(result.ok ? '' : result.error).toContain(expected);
  });
});

describe('readDesignSystem', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'generic-read-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const folderWith = (name: string, text?: string): string => {
    const dir = path.join(root, name);
    mkdirSync(dir);
    if (text !== undefined) writeFileSync(path.join(dir, 'design-system.json'), text);
    return dir;
  };

  it('reads a valid file', () => {
    expect(readDesignSystem(folderWith('valid', JSON.stringify(kite)))).toEqual({
      ok: true,
      value: kite,
    });
  });

  it.each<[string, string | undefined, string]>([
    ['a missing file', undefined, 'There is no design-system.json in'],
    ['invalid JSON', '{ "source": ', 'is not valid JSON'],
    [
      'a field of the wrong kind',
      JSON.stringify({ ...kite, components: [{ name: 'Button', import: { name: 3 } }] }),
      'components[0].import.name',
    ],
  ])('returns an error for %s', (label, text, expected) => {
    const result = readDesignSystem(folderWith(label.replaceAll(' ', '-'), text));
    expect(result.ok).toBe(false);
    expect(result.ok ? '' : result.error).toContain(expected);
  });
});
