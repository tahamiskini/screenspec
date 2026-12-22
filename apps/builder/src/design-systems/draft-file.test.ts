import { describe, expect, it } from 'vitest';
import type { LibraryInspection, LinkResponse } from '../design-systems-api.ts';
import { buildDraft, defaultOn, FRAME_TEMPLATE, frameTemplate } from './draft-file.ts';

const inspection = (providers: LibraryInspection['providers']): LibraryInspection => ({
  packageName: '@mui/stand-in',
  version: '1.0.0',
  catalogVersion: '1.0.0',
  exports: [],
  providers,
  cssFiles: [],
  problems: [],
  skippedEntries: [],
});

const located = (name: string, kind: 'component' | 'function', module = '@mui/stand-in') => ({
  name,
  kind,
  rank: 0,
  reason: '',
  module,
  importKind: 'named' as const,
});

describe('frameTemplate', () => {
  it('creates the theme once and wraps the canvas in the provider, when the library has both', () => {
    const text = frameTemplate(
      inspection([located('ThemeProvider', 'component'), located('createTheme', 'function')]),
    );
    expect(text).toContain("import { createTheme, ThemeProvider } from '@mui/stand-in';");
    expect(text).toContain('const theme = createTheme();');
    expect(text).toContain('<ThemeProvider theme={theme}>{children}</ThemeProvider>');
  });

  it('imports from each module when the two live in different ones', () => {
    const text = frameTemplate(
      inspection([
        located('ThemeProvider', 'component', 'ui/styles'),
        located('createTheme', 'function', 'ui/theme'),
      ]),
    );
    expect(text).toContain("import { ThemeProvider } from 'ui/styles';");
    expect(text).toContain("import { createTheme } from 'ui/theme';");
  });

  it.each([
    ['no theme function', [located('ThemeProvider', 'component')]],
    ['no provider component', [located('createTheme', 'function')]],
    ['neither', []],
  ])('is the empty frame with %s', (_label, providers) => {
    expect(frameTemplate(inspection(providers))).toBe(FRAME_TEMPLATE);
  });

  it('puts the styles into the canvas frame when @emotion/cache is installed', () => {
    const library = inspection([
      located('ThemeProvider', 'component'),
      located('createTheme', 'function'),
    ]);
    const text = frameTemplate(library, ['@emotion/cache', '@emotion/react']);
    expect(text).toContain("import createCache from '@emotion/cache';");
    expect(text).toContain('<CacheProvider value={cache}>');
    // Each import of the frame has to be the design system's own dependency
    expect(frameTemplate(library, ['@emotion/cache'])).not.toContain('CacheProvider');
  });
});

describe('defaultOn', () => {
  it('leaves out a prop that only takes null', () => {
    const prop = (kind: 'null' | 'string') => ({
      name: 'children',
      type: { kind },
      required: false,
      origin: { declaredIn: 'ChipProps', inherited: false },
    });
    expect(defaultOn('children', prop('null'))).toBe(false);
    expect(defaultOn('label', prop('string'))).toBe(true);
  });
});

describe('buildDraft', () => {
  const component = (name: string) => ({
    name,
    module: 'kit',
    kind: 'named' as const,
    valueKind: 'component' as const,
    statics: [],
    propsRead: true,
    def: {
      name,
      symbol: name,
      module: 'kit',
      origin: { symbol: name, file: 'index.d.ts' },
      props: {
        sx: {
          name: 'sx',
          type: { kind: 'opaque' as const, reason: 'too-large' as const, tsType: 'SxProps' },
          required: false,
          origin: { declaredIn: `${name}Props`, inherited: false },
        },
      },
      slots: {},
      examples: [],
    },
  });

  it('curates a confirmed part like a chosen component', () => {
    const exports = [component('Card'), component('CardContent')];
    const { file } = buildDraft({
      link: { packageName: 'kit', sourcePath: '../kit' } as LinkResponse,
      inspection: { ...inspection([]), exports },
      selected: ['kit#Card'],
      propChoices: {},
      closeChoices: {},
      partChoices: { CardContent: true },
      theme: { provider: undefined, props: [], css: [] },
      spacing: { kind: 'flex' },
    });
    expect(file.curation.overrides.CardContent?.dropProps).toEqual(['sx']);
  });

  it('marks a confirmed part to be drawn without a wrapper when asked', () => {
    const { file } = buildDraft({
      link: { packageName: 'kit', sourcePath: '../kit' } as LinkResponse,
      inspection: { ...inspection([]), exports: [component('Card'), component('CardContent')] },
      selected: ['kit#Card'],
      propChoices: {},
      closeChoices: {},
      partChoices: { CardContent: true },
      bareParts: { CardContent: true },
      theme: { provider: undefined, props: [], css: [] },
      spacing: { kind: 'flex' },
    });
    expect(file.components.map(({ name, bare }) => [name, bare])).toEqual([
      ['Card', undefined],
      ['CardContent', true],
    ]);
  });
});
