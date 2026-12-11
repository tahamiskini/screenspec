import { describe, expect, it } from 'vitest';
import { toMarkdown } from './export-markdown.ts';
import { fixtureCatalog, loginSpec } from './testing/fixture-catalog.ts';
import type { Spec } from './types.ts';
import { validate } from './validate.ts';

const golden = (name: string) => `./__golden__/markdown/${name}.md`;

/** Every shape the export handles: props of each kind, named slots, nested nodes, an empty region. */
const mixed: Spec = {
  ...loginSpec(),
  name: 'Mixed',
  layout: 'sidebar',
  regions: {
    main: [
      {
        id: 'n1',
        component: 'Card',
        slots: {
          children: [
            'Intro text',
            {
              id: 'n2',
              component: 'Button',
              props: {
                fullWidth: true,
                color: 'red',
                gradient: { from: 'blue', to: 'cyan' },
              },
              slots: {
                leftSection: [{ id: 'n3', component: 'Title', slots: { children: ['Icon'] } }],
                children: ['Save', 'now'],
              },
            },
            {
              id: 'n4',
              component: 'Table',
              slots: {
                children: [{ id: 'n5', component: 'TableTr', props: { label: 'Row "1"' } }],
              },
            },
          ],
        },
      },
    ],
    header: [{ id: 'n6', component: 'Title', props: { order: 1 }, slots: { children: ['Mixed'] } }],
  },
};

/** A spec with problems, so the issues section has entries. */
const broken: Spec = {
  ...loginSpec(),
  name: 'Broken',
  regions: {
    ...loginSpec().regions,
    main: [{ id: 'b', component: 'Button', props: { variant: 'filed' } }],
    footer: ['Lost text'],
  },
};

describe('toMarkdown', () => {
  it.each<[string, Spec]>([
    ['login', loginSpec()],
    ['mixed', mixed],
    ['broken', broken],
  ])('writes %s', async (name, spec) => {
    await expect(toMarkdown(spec, validate(spec, fixtureCatalog))).toMatchFileSnapshot(
      golden(name),
    );
  });

  it('puts one text child on the node line', () => {
    expect(toMarkdown(loginSpec(), [])).toContain('- **Button** `variant="light"` "Cancel"');
  });
});
