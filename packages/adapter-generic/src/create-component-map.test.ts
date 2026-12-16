import type { ComponentMapEntry } from '@screen-builder/catalog';
import type { ElementType, FunctionComponent, ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { createComponentMap } from './create-component-map.ts';
import { kite } from './testing/kite.ts';

const Button = () => null;
const Avatar = () => null;
const Card = () => null;
const CardSection = () => null;
const ThemeProvider = () => null;
const Frame = () => null;
const renders = { Button, Avatar, Card, CardSection };
const options = { name: 'kite', packageName: 'kite-ui' };

describe('createComponentMap', () => {
  const map = createComponentMap(kite, renders, { ...options, provider: ThemeProvider });

  it('names the design system and has an entry per component, in order', () => {
    expect(map.designSystem).toBe('kite');
    expect(Object.keys(map.components)).toEqual(['Button', 'Avatar', 'Card', 'CardSection']);
    expect(map.components.Button?.render).toBe(Button);
  });

  it('imports from the package unless an entry names another module, with kind and member', () => {
    expect(map.components.Button?.import).toEqual({ from: 'kite-ui', name: 'Button' });
    expect(map.components.Avatar?.import).toEqual({
      from: 'kite-ui/avatar',
      name: 'Avatar',
      kind: 'default',
    });
    expect(map.components.CardSection?.import).toEqual({
      from: 'kite-ui',
      name: 'Card',
      member: 'Section',
    });
  });

  it('carries preview, inline and starter from the JSON, and gives parts no preview', () => {
    expect(map.components.Button).toMatchObject({
      preview: { props: { size: 'sm' }, text: 'Button' },
      inline: true,
    });
    expect(map.components.Avatar?.preview).toBeUndefined();
    expect(map.components.Card?.starter).toEqual(kite.components[2]?.starter);
    expect(map.components.CardSection?.preview).toBe(false);
  });

  it('lets an explicit preview of a part stand', () => {
    const file = {
      ...kite,
      components: kite.components.map((entry) =>
        entry.name === 'CardSection' ? { ...entry, preview: { text: 'Section' } } : entry,
      ),
    };
    expect(createComponentMap(file, renders, options).components.CardSection?.preview).toEqual({
      text: 'Section',
    });
  });

  it('writes the stack from the spacing', () => {
    expect(map.stack?.({ ...settingsOf(), direction: 'row' }).attributes).toContain(
      'direction="horizontal"',
    );
    expect(
      createComponentMap({ ...kite, spacing: { kind: 'flex' } }, renders, options).stack,
    ).toBeUndefined();
  });

  describe('provider', () => {
    const render = (provider: ElementType | undefined): unknown =>
      (provider as FunctionComponent<{ children: ReactNode }> | undefined)?.({
        children: 'screen',
      });

    it('wraps the screen in the theme provider with the JSON props', () => {
      expect(render(map.provider)).toMatchObject({
        type: ThemeProvider,
        props: { mode: 'light', children: 'screen' },
      });
    });

    it('merges provider props given in code over the JSON ones', () => {
      const merged = createComponentMap(kite, renders, {
        ...options,
        provider: ThemeProvider,
        providerProps: { mode: 'dark', theme: {} },
      });
      expect(render(merged.provider)).toMatchObject({ props: { mode: 'dark', theme: {} } });
    });

    it('prefers the frame component', () => {
      const framed = createComponentMap(kite, renders, {
        ...options,
        provider: ThemeProvider,
        frame: { Frame },
      });
      expect(framed.provider).toBe(Frame);
    });

    it('has none without a theme provider in the JSON and no Frame', () => {
      const { theme: _theme, ...bare } = kite;
      expect(createComponentMap(bare, renders, options).provider).toBeUndefined();
      expect(createComponentMap(kite, renders, options).provider).toBeUndefined();
    });
  });

  it('applies the frame entries last, only to components that exist', () => {
    const inline = (props: Readonly<Record<string, unknown>>) => props.fullWidth !== true;
    const entries: Record<string, Partial<ComponentMapEntry<ElementType>>> = {
      Button: { inline },
      Nope: { inline: true },
    };
    const framed = createComponentMap(kite, renders, { ...options, frame: { entries } });
    expect(framed.components.Button?.inline).toBe(inline);
    expect(framed.components.Button?.import).toEqual({ from: 'kite-ui', name: 'Button' });
    expect(framed.components.Nope).toBeUndefined();
  });

  it.each<[string, unknown, Record<string, ElementType>, string]>([
    [
      'JSON that is not a design system',
      { components: 1 },
      renders,
      'design-system.json is not valid',
    ],
    ['a component without a render', kite, { Button }, 'No component given for Avatar'],
  ])('throws for %s', (_label, json, given, message) => {
    expect(() => createComponentMap(json, given, options)).toThrow(message);
  });
});

function settingsOf() {
  return {
    direction: 'column',
    gap: 16,
    align: 'stretch',
    wrap: false,
    justify: 'start',
    grow: false,
  } as const;
}
