import type { ComponentDef, DesignSystemFile, PropDef, TypeNode } from '@screen-builder/catalog';
import { describe, expect, it } from 'vitest';
import type { InspectedExport } from './inspect-types.ts';
import {
  type ComponentStates,
  componentStates,
  type DesignSystemDraft,
  defaultRules,
  failingState,
  openDecisionCounts,
  openDecisions,
  providerNeeds,
  suggestAllowedValues,
  suggestedProvider,
  suggestParts,
  suggestPresentation,
  suggestProviders,
} from './suggest.ts';

const prop = (type: TypeNode, extra: Partial<PropDef> = {}): PropDef => ({
  type,
  required: false,
  origin: { declaredIn: 'ButtonProps', inherited: false },
  ...extra,
});

describe('suggestAllowedValues', () => {
  it.each<[string, TypeNode, (string | number | boolean | null)[] | undefined, object]>([
    [
      'a closed union',
      { kind: 'enum', values: ['sm', 'md'], open: false },
      undefined,
      { values: ['sm', 'md'], source: 'type', needsCloseEnums: false },
    ],
    [
      'a closed union, story values it lists',
      { kind: 'enum', values: ['sm', 'md'], open: false },
      ['md', 'sm'],
      { values: ['sm', 'md'], source: 'both', needsCloseEnums: false },
    ],
    [
      'a closed union, a story value it does not allow',
      { kind: 'enum', values: ['sm', 'md'], open: false },
      ['xl'],
      { values: ['sm', 'md'], source: 'type', needsCloseEnums: false },
    ],
    [
      'an open union gets the story values and needs closeEnums',
      { kind: 'enum', values: ['solid', 'outline'], open: true },
      ['ghost', 'solid'],
      { values: ['solid', 'outline', 'ghost'], source: 'both', needsCloseEnums: true },
    ],
    [
      'an open union without Storybook',
      { kind: 'enum', values: ['solid'], open: true },
      undefined,
      { values: ['solid'], source: 'type', needsCloseEnums: true },
    ],
    [
      'one literal',
      { kind: 'literal', value: 'only' },
      undefined,
      { values: ['only'], source: 'type', needsCloseEnums: false },
    ],
    [
      'a number union',
      { kind: 'enum', values: [1, 2, 3], open: false },
      undefined,
      { values: [1, 2, 3], source: 'type', needsCloseEnums: false },
    ],
    [
      'literals inside a union',
      {
        kind: 'union',
        members: [{ kind: 'enum', values: ['a', 'b'], open: false }, { kind: 'number' }],
      },
      undefined,
      { values: ['a', 'b'], source: 'type', needsCloseEnums: false },
    ],
    [
      'an open member inside a union',
      {
        kind: 'union',
        members: [{ kind: 'enum', values: ['a'], open: true }, { kind: 'number' }],
      },
      undefined,
      { values: ['a'], source: 'type', needsCloseEnums: true },
    ],
    [
      'text with story values is sample text, not choices',
      { kind: 'string' },
      ['Save', 'Save', 'Cancel'],
      { values: [], source: 'none', needsCloseEnums: false, samples: ['Save', 'Cancel'] },
    ],
    [
      'a boolean has nothing to list',
      { kind: 'boolean' },
      [true],
      { values: [], source: 'none', needsCloseEnums: false, samples: [] },
    ],
  ])('%s', (_name, type, storyArgs, expected) => {
    expect(suggestAllowedValues(prop(type), storyArgs)).toMatchObject(expected);
  });
});

describe('suggestParts', () => {
  it.each<[string, Parameters<typeof suggestParts>[0], object[]]>([
    [
      'a name that starts with another export',
      [{ name: 'Card' }, { name: 'CardSection' }, { name: 'Button' }],
      [{ name: 'CardSection', owner: 'Card', via: 'name', importName: 'CardSection' }],
    ],
    [
      'a static member',
      [{ name: 'Card', statics: ['Section'] }],
      [
        {
          name: 'CardSection',
          owner: 'Card',
          via: 'static',
          importName: 'Card',
          member: 'Section',
        },
      ],
    ],
    [
      'found both ways: the static member wins',
      [{ name: 'Card', statics: ['Section'] }, { name: 'CardSection' }],
      [{ name: 'CardSection', owner: 'Card', via: 'static', member: 'Section' }],
    ],
    [
      'the longest owner wins',
      [{ name: 'Card' }, { name: 'CardHeader' }, { name: 'CardHeaderTitle' }],
      [
        { name: 'CardHeader', owner: 'Card' },
        { name: 'CardHeaderTitle', owner: 'CardHeader' },
      ],
    ],
    ['a prefix inside a word is not a part (Tab, Table)', [{ name: 'Tab' }, { name: 'Table' }], []],
    ['a lower-case export is no owner', [{ name: 'use' }, { name: 'useCard' }], []],
    ['nothing in common', [{ name: 'Button' }, { name: 'Badge' }], []],
  ])('%s', (_name, candidates, expected) => {
    expect(suggestParts(candidates)).toMatchObject(expected);
    expect(suggestParts(candidates)).toHaveLength(expected.length);
  });
});

describe('suggestProviders', () => {
  it('ranks theme providers, other providers, create*Theme and *Theme, then by name', () => {
    expect(
      suggestProviders([
        'Button',
        'darkTheme',
        'createAcmeTheme',
        'TooltipProvider',
        'AcmeThemeProvider',
        'ThemeProvider',
        'useTheme',
        'AcmeThemeProvider',
      ]).map(({ name, kind, rank }) => [name, kind, rank]),
    ).toEqual([
      ['AcmeThemeProvider', 'component', 0],
      ['ThemeProvider', 'component', 0],
      ['TooltipProvider', 'component', 1],
      ['createAcmeTheme', 'function', 2],
      ['darkTheme', 'function', 3],
    ]);
  });

  it('calls a theme object a value, not a function', () => {
    expect(
      suggestProviders(['defaultTheme', 'createTheme'], {
        defaultTheme: 'value',
        createTheme: 'function',
      }).map(({ name, kind }) => [name, kind]),
    ).toEqual([
      ['createTheme', 'function'],
      ['defaultTheme', 'value'],
    ]);
  });

  it('calls a component named like a theme a provider, a plain `Theme` first', () => {
    expect(
      suggestProviders(['LinkProvider', 'MediaTheme', 'Theme', 'defineTheme'], {
        LinkProvider: 'component',
        MediaTheme: 'component',
        Theme: 'component',
        defineTheme: 'function',
      }).map(({ name, kind }) => [name, kind]),
    ).toEqual([
      ['Theme', 'component'],
      ['LinkProvider', 'component'],
      ['MediaTheme', 'component'],
      ['defineTheme', 'function'],
    ]);
  });

  it('finds none in a library without providers', () => {
    expect(suggestProviders(['Button', 'Card'])).toEqual([]);
  });
});

const component = (props: Record<string, PropDef>): ComponentDef => ({
  name: 'Button',
  props,
  slots: {},
  examples: [],
  origin: { file: 'x', symbol: 'Button' },
});

describe('suggestedProvider', () => {
  const required = (type: TypeNode): PropDef => ({ ...prop(type), required: true });

  it('lists the props a provider needs, and which take a plain value', () => {
    expect(
      providerNeeds(
        component({
          children: required({ kind: 'node' }),
          locale: required({
            kind: 'union',
            members: [{ kind: 'enum', values: ['en'], open: false }, { kind: 'string' }],
          }),
          theme: required({ kind: 'opaque', reason: 'too-large', tsType: 'DefinedTheme' }),
          mode: prop({ kind: 'string' }),
        }),
      ),
    ).toEqual([
      { name: 'locale', plain: true },
      { name: 'theme', plain: false },
    ]);
  });

  it('passes over a provider that would break without a prop, and over functions', () => {
    const at = (name: string, extra: object = {}) => ({
      name,
      kind: 'component' as const,
      rank: 1,
      reason: '',
      module: 'kit',
      importKind: 'named' as const,
      ...extra,
    });
    const locale = at('InternationalizationProvider', { needs: [{ name: 'locale', plain: true }] });
    expect(suggestedProvider([locale, at('LayerProvider')])?.name).toBe('LayerProvider');
    expect(suggestedProvider([locale, at('createTheme', { kind: 'function' })])).toBeUndefined();
  });
});

const file = (overrides: Partial<DesignSystemFile['curation']> = {}): DesignSystemFile => ({
  source: { kind: 'folder', path: '../lib' },
  components: [
    { name: 'Button', import: { name: 'Button' } },
    { name: 'Card', import: { name: 'Card' }, parts: ['CardSection'] },
    { name: 'CardFooter', import: { name: 'CardFooter' } },
  ],
  curation: {
    props: { dropInheritedFrom: ['HTMLAttributes'], keepInherited: [], dropMatching: ['data-*'] },
    overrides: {},
    ...overrides,
  },
  spacing: { kind: 'flex' },
});

const draft = (props: Record<string, PropDef>, extra: Partial<DesignSystemDraft> = {}) => ({
  file: file(),
  defs: { Button: component(props) },
  ...extra,
});

describe('openDecisions', () => {
  it.each<[string, Record<string, PropDef>, string[]]>([
    [
      'plain values are not open',
      {
        label: prop({ kind: 'string' }),
        count: prop({ kind: 'number' }),
        disabled: prop({ kind: 'boolean' }),
        size: prop({ kind: 'enum', values: ['sm'], open: false }),
        children: prop({ kind: 'node' }),
        onClick: prop({ kind: 'opaque', reason: 'callback', tsType: '() => void' }),
      },
      [],
    ],
    [
      'an open union is open until it is closed',
      { variant: prop({ kind: 'enum', values: ['a'], open: true }) },
      ['enum:variant'],
    ],
    [
      'developer-only props and non-plain props are open',
      {
        asChild: prop({ kind: 'boolean' }),
        theme: prop({ kind: 'object', props: {}, closed: false }),
        render: prop({ kind: 'opaque', reason: 'callback', tsType: '() => void' }),
      },
      ['prop:asChild', 'prop:theme', 'prop:render'],
    ],
    [
      'inherited props the curation drops are not open',
      {
        style: prop(
          { kind: 'object', props: {}, closed: false },
          { origin: { declaredIn: 'HTMLAttributes', inherited: true } },
        ),
        'data-x': prop({ kind: 'object', props: {}, closed: false }),
      },
      [],
    ],
  ])('%s', (_name, props, expected) => {
    expect(openDecisions(draft(props)).map(({ kind, subject }) => `${kind}:${subject}`)).toEqual(
      expected,
    );
  });

  it('closes an open union with closeEnums, and a decided prop is not open', () => {
    const props = {
      variant: prop({ kind: 'enum', values: ['a'], open: true }),
      asChild: prop({ kind: 'boolean' }),
    };
    expect(
      openDecisions({
        file: file({ overrides: { Button: { closeEnums: ['variant'] } } }),
        defs: { Button: component(props) },
        decidedProps: { Button: ['asChild'] },
      }),
    ).toEqual([]);
  });

  it('counts suggested parts until they are confirmed or rejected', () => {
    const suggestedParts = suggestParts([
      { name: 'Card' },
      { name: 'CardSection' },
      { name: 'CardFooter' },
    ]);
    expect(openDecisions(draft({}, { suggestedParts })).map((item) => item.subject)).toEqual([
      'CardFooter',
    ]);
    expect(
      openDecisions(draft({}, { suggestedParts, rejectedParts: { Card: ['CardFooter'] } })),
    ).toEqual([]);
  });

  it('counts a component whose state failed, and ignores unknown states', () => {
    const met = { met: true } as const;
    const states: Record<string, ComponentStates> = {
      Button: { found: met, types: met, import: met, renders: { met: 'unknown' } },
      Card: {
        found: met,
        types: met,
        import: met,
        renders: { met: false, reason: 'Needs a provider.' },
      },
    };
    const decisions = openDecisions(draft({}, { states }));
    expect(decisions).toEqual([
      expect.objectContaining({ component: 'Card', kind: 'state', message: 'Needs a provider.' }),
    ]);
    expect(openDecisionCounts(draft({}, { states }))).toEqual({
      Button: 0,
      Card: 1,
      CardFooter: 0,
    });
  });
});

describe('componentStates', () => {
  const inspected = (extra: Partial<InspectedExport> = {}): InspectedExport => ({
    name: 'Button',
    module: 'acme-ui',
    kind: 'named',
    valueKind: 'component',
    propsRead: true,
    statics: [],
    ...extra,
  });
  const met = { met: true };
  const unknown = { met: 'unknown' };

  it.each<[string, Parameters<typeof componentStates>[0], object]>([
    [
      'everything but the render is known for a read component',
      { name: 'Button', module: 'acme-ui', inspected: inspected() },
      { found: met, types: met, import: met, renders: unknown },
    ],
    [
      'a missing export',
      { name: 'Nope', module: 'acme-ui' },
      {
        found: { met: false, reason: 'acme-ui has no export named Nope.' },
        types: { met: false },
        import: { met: false },
      },
    ],
    [
      'an export that is not a component',
      { name: 'Button', module: 'acme-ui', inspected: inspected({ valueKind: 'function' }) },
      { found: { met: false, reason: 'Button is exported, but it is not a component.' } },
    ],
    [
      'props that could not be read',
      {
        name: 'Button',
        module: 'acme-ui',
        inspected: inspected({ propsRead: false, propsReason: 'Cannot find module react.' }),
      },
      { found: met, types: { met: false, reason: 'Cannot find module react.' }, import: met },
    ],
    [
      'a render the browser reported as failed',
      { name: 'Button', module: 'acme-ui', inspected: inspected(), renders: 'Boom' },
      { renders: { met: false, reason: 'Boom' } },
    ],
    [
      'a render reported as an object',
      { name: 'Button', module: 'acme-ui', inspected: inspected(), renders: { ok: false } },
      { renders: { met: false, reason: 'It did not draw.' } },
    ],
    [
      'a render reported as ok',
      { name: 'Button', module: 'acme-ui', inspected: inspected(), renders: true },
      { renders: met },
    ],
    [
      'a report nobody understands',
      { name: 'Button', module: 'acme-ui', inspected: inspected(), renders: 42 },
      { renders: unknown },
    ],
  ])('%s', (_name, input, expected) => {
    expect(componentStates(input)).toMatchObject(expected);
  });

  it('failingState finds the first unmet state and skips unknown ones', () => {
    const states = componentStates({ name: 'Button', module: 'acme-ui', inspected: inspected() });
    expect(failingState(states)).toBeUndefined();
    expect(failingState({ ...states, types: { met: false, reason: 'x' } })?.reason).toBe('x');
  });
});

describe('suggestPresentation', () => {
  it.each<[string, object | undefined]>([
    ['Button', { category: 'Inputs', inline: true }],
    ['TextField', { category: 'Inputs' }],
    ['Badge', { category: 'Data display', inline: true }],
    ['Card', { category: 'Layout' }],
    ['Alert', { category: 'Feedback' }],
    ['AcmeWidget', undefined],
    ['CardHeader', undefined],
  ])('%s', (name, expected) => {
    expect(suggestPresentation(name)).toEqual(expected);
  });
});

describe('defaultRules', () => {
  const inherited = (declaredIn: string) =>
    prop({ kind: 'string' }, { origin: { declaredIn, inherited: true } });

  it('keeps the rules that drop something', () => {
    const rules = defaultRules([
      component({
        id: inherited('HTMLAttributes'),
        'data-x': inherited('HTMLAttributes'),
        onClick: inherited('DOMAttributes'),
        'aria-label': inherited('AriaAttributes'),
        title: prop({ kind: 'string' }),
      }),
    ]);
    expect(rules.dropMatching).toEqual(['data-*', 'aria-*', 'on*']);
    expect(rules.dropInheritedFrom).toEqual(['HTMLAttributes']);
  });

  it('leaves out a glob that matches no prop', () => {
    const rules = defaultRules([component({ onClick: inherited('DOMAttributes') })]);
    expect(rules.dropMatching).toEqual(['on*']);
  });

  it('leaves out a type whose props all match a glob, because the glob drops them first', () => {
    const rules = defaultRules([
      component({
        'aria-label': inherited('AriaAttributes'),
        'aria-hidden': inherited('AriaAttributes'),
      }),
    ]);
    expect(rules.dropInheritedFrom).toEqual([]);
    expect(rules.dropMatching).toEqual(['aria-*']);
  });
});
