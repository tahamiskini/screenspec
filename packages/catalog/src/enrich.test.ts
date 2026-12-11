import { describe, expect, it } from 'vitest';
import type { Curation } from './curation.ts';
import { addExamples, type ComponentDocs, enrich, resolveComponents } from './enrich.ts';
import type { ComponentDef } from './ir.ts';

const button: ComponentDef = {
  name: 'Button',
  description: 'From the TypeScript types.',
  props: {
    variant: {
      type: { kind: 'enum', values: ['filled', 'light'], open: false },
      required: false,
      origin: { declaredIn: 'ButtonProps', inherited: false },
    },
  },
  slots: { children: { required: false, multiple: true, accepts: 'text' } },
  examples: [],
  origin: { file: 'Button.d.ts', symbol: 'Button' },
};

const docs: ComponentDocs = {
  name: 'Button',
  category: 'Buttons',
  description: 'Starts an action.',
  story: 'buttons-button--filled',
  examples: [
    { name: 'Filled', args: { variant: 'filled', children: 'Continue' } },
    { name: 'Plain', args: {} },
  ],
};

const curation: Curation = {
  components: { from: 'storybook', exclude: ['Portal'] },
  props: { dropInheritedFrom: [], keepInherited: [], dropMatching: [] },
  overrides: {},
};

describe('enrich', () => {
  it('adds the category, description and story', () => {
    expect(enrich(button, docs)).toEqual({
      ...button,
      category: 'Buttons',
      description: 'Starts an action.',
      origin: { file: 'Button.d.ts', symbol: 'Button', story: 'buttons-button--filled' },
    });
  });

  it('keeps the TypeScript description when the docs have none', () => {
    const { description: _, ...withoutDescription } = docs;
    expect(enrich(button, withoutDescription).description).toBe('From the TypeScript types.');
  });

  it('leaves a component without docs unchanged', () => {
    expect(enrich(button, undefined)).toBe(button);
  });
});

describe('addExamples', () => {
  it('sorts each arg into props, or slot text for a slot', () => {
    expect(addExamples(button, docs).examples).toEqual([
      { name: 'Filled', props: { variant: 'filled' }, slots: { children: ['Continue'] } },
      { name: 'Plain', props: {} },
    ]);
  });

  it('keeps a non-text value for a slot as a prop, so validation reports it', () => {
    const example = { name: 'Odd', args: { children: 3 } };
    expect(addExamples(button, { ...docs, examples: [example] }).examples).toEqual([
      { name: 'Odd', props: { children: 3 } },
    ]);
  });

  it('leaves a component without docs unchanged', () => {
    expect(addExamples(button, undefined)).toBe(button);
  });
});

describe('resolveComponents', () => {
  const documented = (...names: string[]) => names.map((name) => ({ ...docs, name }));

  it('keeps an explicit list', () => {
    const explicit = { ...curation, components: ['Card', 'Button'] };
    expect(resolveComponents(explicit, undefined)).toEqual({
      ok: true,
      value: { curation: explicit, unused: [] },
    });
  });

  it('takes documented components in Storybook order, minus exclusions', () => {
    const result = resolveComponents(curation, documented('Card', 'Portal', 'Button'));
    expect(result.ok && result.value.curation.components).toEqual(['Card', 'Button']);
    expect(result.ok && result.value.unused).toEqual([]);
  });

  it('reports an exclusion that matches no documented component', () => {
    const result = resolveComponents(curation, documented('Button'));
    expect(result.ok && result.value.unused).toEqual([
      { path: 'components.exclude.Portal', message: 'Portal is not documented in Storybook' },
    ]);
  });

  it('fails when the curation needs Storybook and there is none', () => {
    expect(resolveComponents(curation, undefined)).toEqual({
      ok: false,
      error: 'The curation takes its components from Storybook, but no Storybook was given.',
    });
  });
});
