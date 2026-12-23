import { rmSync } from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { inspectLibrary, readPackageEntries } from './inspect.ts';
import { ACME_LIBRARY, makeLibrary } from './testing/library.ts';

const KITE = path.resolve(import.meta.dirname, '../../../fixtures/kite-ui');
const made: string[] = [];
function library(files: Record<string, string>) {
  const dir = makeLibrary(files);
  made.push(dir);
  return dir;
}
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});

describe('readPackageEntries', () => {
  it('reads entry points, styles and skipped keys from `exports`', () => {
    const entries = readPackageEntries(library(ACME_LIBRARY));
    expect(entries.exportKeys).toEqual([
      '.',
      './tooltip',
      './styles.css',
      './fonts.css',
      './icons/*',
      './package.json',
    ]);
    expect(entries.entries.map(({ specifier, key }) => [specifier, key])).toEqual([
      ['acme-ui', '.'],
      ['acme-ui/tooltip', './tooltip'],
    ]);
    expect(entries.cssFiles).toEqual(['acme-ui/styles.css', 'acme-ui/fonts.css']);
    expect(entries.skipped).toEqual([
      { entry: './icons/*', reason: 'Wildcard entry points are not read.' },
    ]);
  });

  it('finds the types of a package without `exports`, and its CSS files', () => {
    const dir = library({
      'package.json': JSON.stringify({ name: 'old-ui', version: '1.0.0', types: 'lib/index.d.ts' }),
      'lib/index.d.ts': 'export declare const x: 1;',
      'lib/theme.css': '',
    });
    const entries = readPackageEntries(dir);
    expect(entries.entries.map((entry) => path.relative(dir, entry.file))).toEqual([
      'lib/index.d.ts',
    ]);
    expect(entries.cssFiles).toEqual(['old-ui/lib/theme.css']);
  });

  it('reports a built entry point with no declarations', () => {
    const dir = library({
      'package.json': JSON.stringify({
        name: 'js-ui',
        version: '1.0.0',
        exports: './dist/index.js',
      }),
      'dist/index.js': 'export const x = 1;',
    });
    expect(readPackageEntries(dir)).toMatchObject({
      entries: [],
      skipped: [{ entry: '.', reason: expect.stringContaining('No type declarations') }],
    });
  });

  it.each([
    ['no package.json', {}, 'There is no package.json'],
    ['no name', { 'package.json': '{"version":"1.0.0"}' }, 'has no "name"'],
    ['no version', { 'package.json': '{"name":"x"}' }, 'has no "version"'],
  ])('throws for a folder with %s', (_name, files, message) => {
    expect(() => readPackageEntries(library(files))).toThrow(message);
  });
});

describe('inspectLibrary', () => {
  const inspected = inspectLibrary(library(ACME_LIBRARY));
  const byName = (name: string) => inspected.exports.find((item) => item.name === name);

  it('classifies every value export', () => {
    expect(
      Object.fromEntries(inspected.exports.map((item) => [item.name, item.valueKind])),
    ).toEqual({
      Button: 'component',
      Badge: 'component',
      Card: 'component',
      CardFooter: 'component',
      AcmeThemeProvider: 'component',
      Legacy: 'component',
      Tooltip: 'component',
      createAcmeTheme: 'function',
      useAcmeTheme: 'function',
      VERSION: 'value',
    });
  });

  it('lists components first, and records the module and the kind of import', () => {
    expect(inspected.exports.slice(0, 7).every((item) => item.valueKind === 'component')).toBe(
      true,
    );
    expect(byName('Button')).toMatchObject({ module: 'acme-ui', kind: 'named' });
    expect(byName('Tooltip')).toMatchObject({ module: 'acme-ui/tooltip', kind: 'default' });
  });

  it('reads props, with nothing dropped, from forwardRef, memo, function and class components', () => {
    expect(Object.keys(byName('Button')?.def?.props ?? {})).toEqual(
      expect.arrayContaining(['variant', 'size', 'asChild', 'children', 'onClick', 'ref']),
    );
    expect(byName('Button')?.def?.props.variant?.type).toEqual({
      kind: 'enum',
      values: ['solid', 'outline'],
      open: true,
    });
    expect(Object.keys(byName('Badge')?.def?.props ?? {})).toEqual(['children', 'tone']);
    expect(Object.keys(byName('Card')?.def?.props ?? {})).toEqual(['children', 'padding']);
    expect(Object.keys(byName('Tooltip')?.def?.props ?? {})).toEqual(['children', 'label']);
    expect(byName('Legacy')).toMatchObject({ propsRead: true });
    expect(byName('Button')?.def?.name).toBe('Button');
  });

  it('finds static members that are components, and only those', () => {
    expect(byName('Card')?.statics).toEqual(['Section']);
    expect(byName('Button')?.statics).toEqual([]);
  });

  it('suggests providers with the module to import them from', () => {
    expect(inspected.providers.map(({ name, kind, module }) => [name, kind, module])).toEqual([
      ['AcmeThemeProvider', 'component', 'acme-ui'],
      ['createAcmeTheme', 'function', 'acme-ui'],
    ]);
  });

  it('lists the CSS files and the entries it could not read', () => {
    expect(inspected.cssFiles).toEqual(['acme-ui/styles.css', 'acme-ui/fonts.css']);
    expect(inspected.skippedEntries).toEqual([
      { entry: './icons/*', reason: 'Wildcard entry points are not read.' },
    ]);
    expect(inspected).toMatchObject({ packageName: 'acme-ui', version: '2.0.1' });
    expect(inspected.catalogVersion).toMatch(/^2\.0\.1-[0-9a-f]{8}$/);
  });

  it('adds Storybook arg values per prop', () => {
    const withStories = inspectLibrary(library(ACME_LIBRARY), {
      storybook: [
        {
          name: 'Button',
          story: 'button--primary',
          examples: [
            { name: 'Primary', args: { variant: 'ghost', size: 'sm' } },
            { name: 'Other', args: { variant: 'ghost' } },
          ],
        },
      ],
    });
    expect(withStories.exports.find((item) => item.name === 'Button')?.storyArgs).toEqual({
      variant: ['ghost'],
      size: ['sm'],
    });
  });

  it('reads the kite fixture: source files, a default export, no providers named like one', () => {
    const kite = inspectLibrary(KITE);
    expect(kite.exports.map(({ name, module, kind }) => [name, module, kind])).toEqual([
      ['Avatar', 'kite-ui/avatar', 'default'],
      ['Button', 'kite-ui', 'named'],
      ['Card', 'kite-ui', 'named'],
      ['ThemeProvider', 'kite-ui', 'named'],
    ]);
    expect(kite.cssFiles).toEqual(['kite-ui/styles.css']);
    expect(kite.providers[0]).toMatchObject({ name: 'ThemeProvider', rank: 0 });
    expect(kite.exports.every((item) => item.propsRead)).toBe(true);
  });

  it('says why props could not be read, for one component, and reads the others', () => {
    const dir = library({
      'package.json': JSON.stringify({ name: 'odd-ui', version: '1.0.0', types: 'index.d.ts' }),
      'index.d.ts': `
        import type { ReactNode } from 'react';
        export declare function Fine(props: { a?: string }): JSX.Element;
        export declare function Odd(first: { a: 1 }, second: { b: 2 }): JSX.Element;
      `,
    });
    const odd = inspectLibrary(dir);
    expect(odd.exports.find((item) => item.name === 'Fine')).toMatchObject({ propsRead: true });
    expect(odd.exports.find((item) => item.name === 'Odd')).toMatchObject({
      propsRead: false,
      propsReason: expect.stringContaining('JSXElementConstructor'),
    });
  });

  it('gives each broken component its own reason, wherever it stands among the others', () => {
    const dir = library({
      'package.json': JSON.stringify({ name: 'odd-ui', version: '1.0.0', types: 'index.d.ts' }),
      'index.d.ts': `
        export declare function Alpha(first: { a: 1 }, second: { first: 1 }): JSX.Element;
        export declare function Beta(props: { b?: string }): JSX.Element;
        export declare function Gamma(first: { c: 1 }, second: { third: 3 }): JSX.Element;
        export declare function Delta(props: { d?: number }): JSX.Element;
      `,
    });
    const read = Object.fromEntries(inspectLibrary(dir).exports.map((item) => [item.name, item]));
    expect(read.Alpha?.propsReason).toContain('first: 1');
    expect(read.Gamma?.propsReason).toContain('third: 3');
    expect(Object.keys(read.Beta?.def?.props ?? {})).toEqual(['b']);
    expect(Object.keys(read.Delta?.def?.props ?? {})).toEqual(['d']);
  });

  it('reports a problem when React is not installed next to the library', () => {
    const dir = library(ACME_LIBRARY);
    rmSync(path.join(dir, 'node_modules'));
    const bare = inspectLibrary(dir);
    expect(bare.problems).toEqual([expect.stringContaining("React's types were not found")]);
    expect(bare.exports.find((item) => item.name === 'Button')?.valueKind).not.toBe('component');
    expect(inspectLibrary(library(ACME_LIBRARY)).problems).toEqual([]);
  });
});
