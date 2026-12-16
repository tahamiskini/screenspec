import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { DesignSystemFile, DesignSystemSource } from '@screen-builder/catalog';
import { afterAll, describe, expect, it } from 'vitest';
import { generatePropsTs } from './generate.ts';
import { createGenericSource, withOverride } from './source.ts';

// Under the package so `react` resolves from its node_modules, like a design system folder in the repo
const root = mkdtempSync(path.join(import.meta.dirname, '..', '.work-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const LIBRARY: Record<string, string> = {
  'package.json': JSON.stringify({
    name: 'kite-ui',
    version: '0.1.0',
    type: 'module',
    exports: { '.': './index.ts', './avatar': './avatar.ts' },
  }),
  'index.ts': `import type { ReactNode } from 'react';

/** The size of a button. */
export function Button(props: { variant?: 'solid' | 'outline'; children?: ReactNode }) {
  return props.children;
}

function CardRoot(props: { padding?: number; children?: ReactNode }) {
  return props.children;
}
function Section(props: { title: string; children?: ReactNode }) {
  return props.children;
}
export const Card = Object.assign(CardRoot, { Section });
`,
  'avatar.ts': `export default function Avatar(props: { size?: 'sm' | 'lg'; src: string }) {
  return props.src;
}
`,
};

const file: DesignSystemFile = {
  source: { kind: 'folder', path: '../lib' },
  components: [
    { name: 'Button', import: { name: 'Button' }, category: 'Buttons' },
    { name: 'Avatar', import: { from: 'kite-ui/avatar', name: 'Avatar', kind: 'default' } },
    { name: 'Card', import: { name: 'Card' }, parts: ['CardSection'] },
    { name: 'CardSection', import: { name: 'Card', member: 'Section' } },
  ],
  curation: {
    props: { dropInheritedFrom: [], keepInherited: [], dropMatching: ['data-*'] },
    overrides: {},
  },
  spacing: { kind: 'flex' },
};

function write(dir: string, files: Record<string, string>): void {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    writeFileSync(path.join(dir, name), text);
  }
}

const lib = path.join(root, 'lib');
const ds = path.join(root, 'kite');
write(lib, LIBRARY);
write(ds, {
  'design-system.json': JSON.stringify(file),
  'props.ts': generatePropsTs(file, 'kite-ui'),
});
mkdirSync(path.join(ds, 'node_modules'), { recursive: true });
symlinkSync(lib, path.join(ds, 'node_modules/kite-ui'), 'dir');

describe('createGenericSource', () => {
  const source = createGenericSource(ds);

  it('identifies a folder source by the folder name and the folder version', () => {
    const id = source.identify();
    expect(id.name).toBe('kite');
    expect(id.version).toMatch(/^0\.1\.0-[0-9a-f]{8}$/);
    expect(id.source).toBe('folder:../lib');
  });

  it('identifies an npm source by the installed version', () => {
    const npm = createGenericSource(ds, {
      file: { ...file, source: { kind: 'npm', package: 'kite-ui', version: '0.1.0' } },
    });
    expect(npm.identify()).toEqual({ name: 'kite', version: '0.1.0', source: 'npm:kite-ui' });
  });

  it('takes the curation from the file', () => {
    expect(source.curation.components).toEqual(['Button', 'Avatar', 'Card', 'CardSection']);
    expect(source.curation.overrides.CardSection).toEqual({ containment: { parents: ['Card'] } });
  });

  it('extracts props types through props.ts and records how each is imported', () => {
    const defs = source.extract(['Button', 'Avatar', 'Card', 'CardSection']);
    expect(defs.map((def) => def.name)).toEqual(['Button', 'Avatar', 'Card', 'CardSection']);
    const byName = Object.fromEntries(defs.map((def) => [def.name, def]));

    expect(byName.Button).toMatchObject({
      module: 'kite-ui',
      category: 'Buttons',
      origin: { symbol: 'Button' },
    });
    expect(byName.Button?.importKind).toBeUndefined();
    expect(byName.Button?.props.variant?.type).toEqual({
      kind: 'enum',
      values: ['solid', 'outline'],
      open: false,
    });
    expect(byName.Avatar).toMatchObject({
      module: 'kite-ui/avatar',
      importKind: 'default',
      origin: { symbol: 'Avatar' },
    });
    expect(byName.Avatar?.props.src?.required).toBe(true);
    expect(byName.CardSection).toMatchObject({
      module: 'kite-ui',
      origin: { symbol: 'Card.Section' },
    });
    expect(byName.CardSection?.props.title?.required).toBe(true);
  });

  it('extracts only the components asked for, in the order asked', () => {
    expect(source.extract(['Card', 'Button']).map((def) => def.name)).toEqual(['Card', 'Button']);
  });

  it('throws when the folder has no design-system.json', () => {
    expect(() => createGenericSource(path.join(root, 'empty')).curation).toThrow(
      'There is no design-system.json',
    );
  });
});

describe('withOverride', () => {
  const base = createGenericSource(ds);

  it('is the base without an override, or one without source', () => {
    expect(withOverride(base)).toBe(base);
    expect(withOverride(base, {})).toBe(base);
  });

  it('applies the override, which gets the base', () => {
    const changed: DesignSystemSource = {
      ...base,
      identify: () => ({ ...base.identify(), name: 'x' }),
    };
    const result = withOverride(base, {
      source: (given) => {
        expect(given).toBe(base);
        return changed;
      },
    });
    expect(result.identify().name).toBe('x');
  });
});
