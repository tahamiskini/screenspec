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
