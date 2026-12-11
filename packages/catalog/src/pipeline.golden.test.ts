/**
 * Golden files for each catalog stage, run on a small fixture. A changed golden file is a reviewed
 * change: run `pnpm vitest run packages/catalog -u` and read the diff.
 */
import { describe, expect, it } from 'vitest';
import { buildCatalog, goldenStringify } from './build.ts';
import { curate } from './curate.ts';
import type { Curation } from './curation.ts';
import { addExamples, type ComponentDocs, enrich, resolveComponents } from './enrich.ts';
import type { ComponentDef, PropDef, TypeNode } from './ir.ts';
import { normalize } from './normalize.ts';

function prop(type: TypeNode, declaredIn: string, inherited = false): PropDef {
  return { type, required: false, origin: { declaredIn, inherited } };
}

const size: TypeNode = { kind: 'enum', values: ['xs', 'xl', 'md', 'sm', 'lg'], open: true };

const extracted: readonly ComponentDef[] = [
  {
    name: 'Button',
    description: 'From the TypeScript types.',
    props: {
      children: prop({ kind: 'node' }, 'ButtonProps'),
      leftSection: prop(
        { kind: 'union', members: [{ kind: 'node' }, { kind: 'string' }] },
        'ButtonProps',
      ),
      variant: prop(
        { kind: 'enum', values: ['light', 'filled'], open: true },
        'StylesApiProps',
        true,
      ),
      size: prop(size, 'ButtonProps'),
      radius: prop({ kind: 'union', members: [size, { kind: 'number' }] }, 'ButtonProps'),
      loading: prop({ kind: 'boolean' }, 'ButtonProps'),
      onClick: prop(
        { kind: 'opaque', reason: 'callback', tsType: '(event: MouseEvent) => void' },
        'ButtonProps',
      ),
      m: prop({ kind: 'string' }, 'MantineStyleProps', true),
      'data-disabled': prop({ kind: 'boolean' }, 'ButtonProps'),
    },
    slots: {},
    examples: [],
    origin: { file: 'Button.d.ts', symbol: 'Button' },
  },
  {
    name: 'Card',
    props: {
      children: prop({ kind: 'node' }, 'CardProps'),
      withBorder: prop({ kind: 'boolean' }, 'CardProps'),
      p: prop({ kind: 'string' }, 'MantineStyleProps', true),
    },
    slots: {},
    examples: [],
    origin: { file: 'Card.d.ts', symbol: 'Card' },
  },
  {
    name: 'CardSection',
    props: { children: prop({ kind: 'node' }, 'CardSectionProps') },
    slots: {},
    examples: [],
    origin: { file: 'CardSection.d.ts', symbol: 'Card.Section' },
  },
];

const docs: readonly ComponentDocs[] = [
  {
    name: 'Card',
    category: 'Containers',
    description: 'Groups related content.',
    story: 'containers-card--basic',
    examples: [{ name: 'Basic', args: { withBorder: true } }],
  },
  { name: 'CardSection', category: 'Containers', story: 'containers-card--basic', examples: [] },
  {
    name: 'Button',
    category: 'Buttons',
    description: 'Starts an action.',
    story: 'buttons-button--filled',
    examples: [
      { name: 'Filled', args: { variant: 'filled', children: 'Continue' } },
      { name: 'Loading', args: { loading: true, children: 'Saving' } },
    ],
  },
  { name: 'Portal', category: 'Utilities', story: 'utilities-portal--basic', examples: [] },
];

/** Every rule kind, plus a few that match nothing so the report shows them. */
const curation: Curation = {
  components: { from: 'storybook', exclude: ['Portal', 'Tooltip'] },
  props: {
    dropInheritedFrom: ['MantineStyleProps', 'BoxProps'],
    keepInherited: ['variant'],
    dropMatching: [/^data-/, /^__/],
  },
  overrides: {
    Button: {
      closeEnums: ['variant', 'radius', 'loading'],
      slots: { children: { accepts: 'text' } },
      dropProps: ['onClick'],
    },
    Card: { containment: { children: ['CardSection', 'Button'] } },
    CardSection: {
      containment: { parents: ['Card'] },
      addSlots: { footer: { required: false, multiple: false, accepts: 'any' } },
    },
    Badge: {},
  },
};

const byName = new Map(docs.map((doc) => [doc.name, doc]));
const golden = (stage: string) => `./__golden__/pipeline/${stage}.json`;

describe('catalog pipeline (golden)', () => {
  const normalized = extracted.map(normalize);
  const enriched = normalized.map((component) => enrich(component, byName.get(component.name)));
  const resolved = resolveComponents(curation, docs);
  if (!resolved.ok) throw new Error(resolved.error);
  const curated = curate(enriched, resolved.value.curation);

  it('normalize', async () => {
    await expect(goldenStringify(normalized)).toMatchFileSnapshot(golden('1-normalize'));
  });

  it('enrich', async () => {
    await expect(goldenStringify(enriched)).toMatchFileSnapshot(golden('2-enrich'));
  });

  it('curate, with unused rules in the report', async () => {
    const report = {
      ...curated.report,
      unused: [...resolved.value.unused, ...curated.report.unused],
    };
    await expect(goldenStringify({ components: curated.components, report })).toMatchFileSnapshot(
      golden('3-curate'),
    );
  });

  it('addExamples', async () => {
    const withExamples = curated.components.map((component) =>
      addExamples(component, byName.get(component.name)),
    );
    await expect(goldenStringify(withExamples)).toMatchFileSnapshot(golden('4-examples'));
  });

  it('buildCatalog runs the same stages', () => {
    const { catalog } = buildCatalog(
      { name: 'fixture', version: '1.0.0', source: 'test' },
      extracted,
      resolved.value.curation,
      docs,
    );
    const stages = curated.components.map((component) =>
      addExamples(component, byName.get(component.name)),
    );
    expect(Object.values(catalog.components)).toEqual(stages);
  });
});

describe('goldenStringify', () => {
  it('sorts enum values, also inside unions, and object keys', () => {
    expect(JSON.parse(goldenStringify({ b: 1, a: { kind: 'union', members: [size] } }))).toEqual({
      a: { kind: 'union', members: [{ ...size, values: ['lg', 'md', 'sm', 'xl', 'xs'] }] },
      b: 1,
    });
    expect(Object.keys(JSON.parse(goldenStringify({ b: 1, a: 2 })))).toEqual(['a', 'b']);
  });
});
