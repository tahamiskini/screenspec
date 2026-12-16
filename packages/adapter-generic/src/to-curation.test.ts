import type { DesignSystemFile } from '@screen-builder/catalog';
import { describe, expect, it } from 'vitest';
import { kite } from './testing/kite.ts';
import { toCuration } from './to-curation.ts';

describe('toCuration', () => {
  const curation = toCuration(kite);

  it('lists the components in the file order', () => {
    expect(curation.components).toEqual(['Button', 'Avatar', 'Card', 'CardSection']);
  });

  it('turns the globs into anchored regular expressions', () => {
    const names = ['data-id', 'onClickCapture', 'aria-x', 'onClick', 'aria-xy', 'title'];
    const dropped = names.filter((name) => curation.props.dropMatching.some((re) => re.test(name)));
    expect(dropped).toEqual(['data-id', 'onClickCapture', 'aria-x']);
    expect(curation.props.dropInheritedFrom).toEqual(['HTMLAttributes']);
  });

  it('allows a part only inside the component that lists it, and keeps other overrides', () => {
    expect(curation.overrides.CardSection).toEqual({ containment: { parents: ['Card'] } });
    expect(curation.overrides.Button).toEqual({ dropProps: ['form'] });
  });

  it.each<[string, DesignSystemFile['curation']['overrides'], unknown]>([
    [
      'an override with its own containment wins',
      { CardSection: { containment: { parents: ['Card', 'Panel'] } } },
      { containment: { parents: ['Card', 'Panel'] } },
    ],
    [
      'an override without containment is kept and gains the parent',
      { CardSection: { dropProps: ['id'] } },
      { dropProps: ['id'], containment: { parents: ['Card'] } },
    ],
  ])('%s', (_label, overrides, expected) => {
    const result = toCuration({ ...kite, curation: { ...kite.curation, overrides } });
    expect(result.overrides.CardSection).toEqual(expected);
  });

  it('collects every component that lists the part', () => {
    const file: DesignSystemFile = {
      ...kite,
      components: kite.components.map((entry) =>
        entry.name === 'Button' ? { ...entry, parts: ['CardSection'] } : entry,
      ),
    };
    expect(toCuration(file).overrides.CardSection).toEqual({
      containment: { parents: ['Button', 'Card'] },
    });
  });
});
