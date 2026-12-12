import { readdirSync } from 'node:fs';
import path from 'node:path';
import {
  buildCatalog,
  type ComponentDef,
  goldenStringify,
  type ResolvedCuration,
  summarize,
} from '@screen-builder/catalog';
import { beforeAll, describe, expect, it } from 'vitest';
import { entriesFor, extract, identify } from './adapter.ts';
import { curation } from './curation.ts';
import { moduleFor } from './module.ts';

const components = curation.components as readonly string[];
const resolved: ResolvedCuration = { ...curation, components };

let raw: ComponentDef[];
let byName: Record<string, ComponentDef>;

beforeAll(() => {
  raw = extract(components);
  byName = Object.fromEntries(raw.map((component) => [component.name, component]));
}, 30_000);

describe('identify', () => {
  it('names the style and a hash of the committed component files', () => {
    expect(identify()).toEqual({
      name: 'shadcn',
      version: expect.stringMatching(/^new-york-v4-[0-9a-f]{8}$/),
      source: 'local:@/components/ui',
    });
  });

  it('is the same on every call, and the committed catalog folder carries it', () => {
    const { name, version } = identify();
    expect(identify().version).toBe(version);
    const catalogs = readdirSync(path.join(import.meta.dirname, '../../../catalogs'));
    expect(catalogs).toContain(`${name}@${version}`);
  });
});

describe('entriesFor', () => {
  it('reads every props type from the aliases in props.ts', () => {
    expect(entriesFor(['Button', 'CardHeader'])).toEqual([
      { component: 'Button', module: './src/props.ts', propsType: 'ButtonProps', symbol: 'Button' },
      {
        component: 'CardHeader',
        module: './src/props.ts',
        propsType: 'CardHeaderProps',
        symbol: 'CardHeader',
      },
    ]);
  });
});

describe('moduleFor', () => {
  it('puts card parts in the card module and the rest in their own', () => {
    expect(['Button', 'Input', 'Card', 'CardFooter'].map(moduleFor)).toEqual([
      '@/components/ui/button',
      '@/components/ui/input',
      '@/components/ui/card',
      '@/components/ui/card',
    ]);
  });
});

describe('extract (shadcn/ui new-york-v4)', () => {
  it('reads cva variants as closed lists of strings, without the null cva allows', () => {
    expect(byName.Button?.props.variant?.type).toEqual({
      kind: 'enum',
      open: false,
      values: expect.arrayContaining(['default', 'destructive', 'outline', 'secondary', 'ghost']),
    });
    expect(byName.Button?.props.size?.type).toMatchObject({ kind: 'enum', open: false });
    expect(byName.Badge?.props.variant?.default).toEqual({ value: 'default' });
  });

  it('reads the props of the native element too, which curation then hides', () => {
    expect(Object.keys(byName.Button?.props ?? {}).length).toBeGreaterThan(200);
    expect(byName.Button?.props.onClick).toBeDefined();
  });

  it('records the module each component is imported from', () => {
    expect(byName.CardTitle?.module).toBe('@/components/ui/card');
  });
});

describe('goldens (shadcn/ui new-york-v4)', () => {
  // Catch changes to the components' types. After updating a component file, update with
  // `pnpm vitest run packages/adapter-shadcn -u` and review the diff.
  it('keeps the raw catalog', async () => {
    await expect(goldenStringify(summarize(raw))).toMatchFileSnapshot('./__golden__/raw.json');
  });

  it('keeps the curated catalog', async () => {
    const { catalog, report } = buildCatalog(identify(), raw, resolved);
    expect(report.unused).toEqual([]);
    await expect(goldenStringify(catalog)).toMatchFileSnapshot('./__golden__/catalog.json');
  });
});
