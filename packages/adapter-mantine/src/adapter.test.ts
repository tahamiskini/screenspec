import { type ComponentDef, curate, goldenStringify, normalize } from '@screen-builder/catalog';
import { beforeAll, describe, expect, it } from 'vitest';
import { entriesFor, extract, identify } from './adapter.ts';
import { curation } from './curation.ts';

let byName: Record<string, ComponentDef>;

beforeAll(() => {
  byName = Object.fromEntries(extract(['Card', 'Title', 'Button']).map((c) => [c.name, c]));
}, 30_000);

describe('identify', () => {
  it('reports the installed Mantine version', () => {
    expect(identify()).toEqual({ name: 'mantine', version: '9.9.0', source: 'npm:@mantine/core' });
  });
});

describe('entriesFor', () => {
  it('references compound parts with a dot and other components as is', () => {
    expect(entriesFor(['TableThead', 'TextInput']).map((entry) => entry.symbol)).toEqual([
      'Table.Thead',
      'TextInput',
    ]);
  });
});

describe('extract (Mantine 9.9.0)', () => {
  it('reads Button variant as an open list of the 8 documented variants', () => {
    const variant = byName.Button?.props.variant?.type;
    expect(variant).toMatchObject({ kind: 'enum', open: true });
    expect(variant?.kind === 'enum' && [...variant.values].sort()).toEqual(
      [
        'default',
        'filled',
        'gradient',
        'light',
        'outline',
        'subtle',
        'transparent',
        'white',
      ].sort(),
    );
  });

  it('expands Button size, including compact sizes, with its default', () => {
    expect(byName.Button?.props.size).toMatchObject({
      type: {
        kind: 'enum',
        values: [
          'xs',
          'sm',
          'md',
          'lg',
          'xl',
          'compact-xs',
          'compact-sm',
          'compact-md',
          'compact-lg',
          'compact-xl',
        ],
      },
      default: { value: 'sm' },
    });
  });

  it('reads renderable props as nodes and callbacks as opaque', () => {
    expect(byName.Button?.props.leftSection?.type).toEqual({ kind: 'node' });
    expect(byName.Button?.props.children?.type).toEqual({ kind: 'node' });
    expect(byName.Button?.props.loaderProps?.type).toMatchObject({
      kind: 'opaque',
      reason: 'too-large',
    });
  });

  it('reads Title order as a closed list of numbers', () => {
    expect(byName.Title?.props.order).toMatchObject({
      type: { kind: 'enum', values: [1, 2, 3, 4, 5, 6], open: false },
      default: { value: 1 },
    });
  });

  it('keeps theme-dependent defaults as expressions', () => {
    expect(byName.Card?.props.radius?.default).toEqual({ expression: 'theme.defaultRadius' });
  });

  it('separates own props from inherited ones', () => {
    expect(byName.Card?.props.withBorder?.origin).toEqual({
      declaredIn: 'CardProps',
      inherited: false,
    });
    expect(byName.Card?.props.m?.origin).toEqual({
      declaredIn: 'MantineStyleProps',
      inherited: true,
    });
  });

  it('records the declaring file and symbol', () => {
    expect(byName.Button?.origin).toEqual({
      file: '@mantine/core/lib/components/Button/Button.d.ts',
      symbol: 'Button',
    });
  });
});

describe('Button golden (Mantine 9.9.0)', () => {
  // Catches upstream changes to Button's types. After a Mantine upgrade, update with
  // `pnpm vitest run packages/adapter-mantine -u` and review the diff.
  it('normalizes and curates to the committed Button', async () => {
    const { components } = curate([normalize(byName.Button as ComponentDef)], {
      ...curation,
      components: ['Button'],
    });
    await expect(goldenStringify(components[0])).toMatchFileSnapshot('./__golden__/Button.json');
  });
});
