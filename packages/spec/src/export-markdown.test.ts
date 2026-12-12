import { describe, expect, it } from 'vitest';
import { toMarkdown } from './export-markdown.ts';
import { fixtureCatalog, loginSpec, mixedSpec } from './testing/fixture-catalog.ts';
import type { Spec } from './types.ts';
import { validate } from './validate.ts';

const golden = (name: string) => `./__golden__/markdown/${name}.md`;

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
    ['mixed', mixedSpec],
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

describe('toMarkdown regions and stacks', () => {
  it('mentions the region spacing once', () => {
    const text = toMarkdown(loginSpec(), []);
    expect(text.match(/12px gap and 16px padding/g)).toHaveLength(1);
  });

  it('describes a stack in words next to its props', () => {
    const spec = loginSpec([
      {
        id: 's',
        component: '@stack',
        props: { direction: 'row', gap: 'sm' },
        slots: { children: [{ id: 'b', component: 'Button' }] },
      },
      { id: 't', component: '@stack', slots: { children: ['Hi'] } },
    ]);
    const text = toMarkdown(spec, []);
    expect(text).toContain('- **@stack** `direction="row" gap="sm"` (a horizontal stack, 8px gap)');
    expect(text).toContain('- **@stack** (a vertical stack, 16px gap) "Hi"');
  });
});
