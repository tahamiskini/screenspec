import { acmeCatalog, fixtureCatalog } from '@screen-builder/spec/testing';
import { describe, expect, it } from 'vitest';
import {
  createDesignSystemSource,
  designSystemId,
  emptySpec,
  type MapModule,
  parseDesignSystemId,
} from './design-system-source.ts';

const map = { componentMap: { designSystem: 'x', components: {} }, frameCss: '.x{}' } as MapModule;
const catalog = (id: string) => async () => ({ ...fixtureCatalog, designSystem: { id } });
const file = (id: string) => `../../../catalogs/${id}/catalog.json`;

const source = createDesignSystemSource({
  catalogs: {
    [file('mantine@9.9.0')]: async () => fixtureCatalog,
    [file('mantine@9.10.0')]: async () => fixtureCatalog,
    [file('mantine@9.8.0')]: catalog('mantine@9.8.0'),
    [file('acme@1.0.0')]: async () => acmeCatalog,
    [file('orphan@2.0.0')]: async () => fixtureCatalog,
    [file('stale@1.0.0')]: async () => ({ ...fixtureCatalog, irVersion: 1 }),
  },
  maps: { mantine: async () => map, acme: async () => map, stale: async () => map },
});

describe('design system ids', () => {
  it.each([
    ['mantine@9.9.0', { name: 'mantine', version: '9.9.0' }],
    ['shadcn@new-york-4f2a', { name: 'shadcn', version: 'new-york-4f2a' }],
  ])('%s', (id, parts) => {
    expect(parseDesignSystemId(id)).toEqual(parts);
    expect(designSystemId(parts)).toBe(id);
  });

  it('starts a new screen pinned to the id', () => {
    expect(emptySpec('acme@1.0.0', 'Home')).toMatchObject({
      name: 'Home',
      designSystem: { name: 'acme', version: '1.0.0' },
    });
  });
});

describe('catalog ids', () => {
  it('lists every catalog, versions in numeric order', () => {
    expect(source.catalogIds).toEqual([
      'acme@1.0.0',
      'mantine@9.8.0',
      'mantine@9.9.0',
      'mantine@9.10.0',
      'orphan@2.0.0',
      'stale@1.0.0',
    ]);
  });

  it('offers the newest catalog of each design system that has a component map, in registered order', () => {
    expect(source.forNewScreens).toEqual(['mantine@9.10.0', 'acme@1.0.0', 'stale@1.0.0']);
  });
});

describe('unlisted design systems', () => {
  const hidden = createDesignSystemSource({
    catalogs: { [file('acme@1.0.0')]: async () => acmeCatalog },
    maps: { acme: async () => map, other: async () => map },
    unlisted: ['acme'],
  });

  it('are left out of the new-screen list but still load', async () => {
    expect(hidden.forNewScreens).toEqual([]);
    expect(hidden.catalogIds).toEqual(['acme@1.0.0']);
    await expect(hidden.load('acme@1.0.0')).resolves.toMatchObject({ id: 'acme@1.0.0' });
  });
});

describe('load', () => {
  it('loads the catalog with its map, and takes the newest catalog as the installed version', async () => {
    const loaded = await source.load('mantine@9.8.0');
    expect(loaded).toMatchObject({
      id: 'mantine@9.8.0',
      frameCss: '.x{}',
      installedVersion: '9.10.0',
    });
  });

  it.each([
    [
      'a catalog that is not there',
      'acme@2.0.0',
      /uses acme 2\.0\.0\. There is no `catalogs\/acme@2\.0\.0` here\. If it was just added, reload this page\./,
    ],
    [
      'a catalog without a component map',
      'orphan@2.0.0',
      /No component map is registered for orphan\. If it was just added, reload this page\./,
    ],
    ['a catalog in an old format', 'stale@1.0.0', /uses catalog format 1/],
  ])('rejects with a message for %s', async (_label, id, message) => {
    await expect(source.load(id)).rejects.toThrow(message);
  });
});

it('says what `refresh` says when a reload would not help', async () => {
  const built = createDesignSystemSource({ catalogs: {}, maps: {}, refresh: 'build it again' });
  await expect(built.load('acme@1.0.0')).rejects.toThrow(/If it was just added, build it again\.$/);
});

describe('a design system whose library cannot be loaded', () => {
  const missing = async (): Promise<MapModule> => {
    throw new Error('Failed to resolve import "@lib/ui"');
  };
  const cloned = createDesignSystemSource({
    catalogs: { [file('hub@1.0.0-aaaaaaaa')]: async () => fixtureCatalog },
    maps: { hub: missing },
    gitSources: ['hub'],
  });
  const folder = createDesignSystemSource({
    catalogs: { [file('hub@1.0.0')]: async () => fixtureCatalog },
    maps: { hub: missing },
  });

  it('says to run `pnpm cli fetch` when it is cloned from git, keeping the cause', async () => {
    await expect(cloned.load('hub@1.0.0-aaaaaaaa')).rejects.toThrow(
      /run `pnpm cli fetch --ds hub`.*Failed to resolve import "@lib\/ui"/,
    );
  });

  it('says to run `pnpm install` for any other design system, keeping the cause', async () => {
    await expect(folder.load('hub@1.0.0')).rejects.toThrow(
      /run `pnpm install`.*reload.*Failed to resolve import "@lib\/ui"/,
    );
  });
});
