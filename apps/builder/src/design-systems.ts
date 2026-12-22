import {
  createDesignSystemSource,
  type MapLoaders,
  type MapModule,
} from './design-system-source.ts';

/**
 * Design systems described by `design-systems/<name>/design-system.json` (ADR 34), found by folder: each
 * has a generated `components.ts` that exports its `componentMap` and `frameCss`.
 */
const foundMaps = import.meta.glob<MapModule>('../../../design-systems/*/components.ts');

/** Each found design system's `design-system.json`, by file path. Only `listed` and the source kind are read here. */
const foundFiles = import.meta.glob<{ listed?: boolean; source?: { kind?: string } }>(
  '../../../design-systems/*/design-system.json',
  { eager: true, import: 'default' },
);

/** Folder names of the found design systems that say `"listed": false`, such as test fixtures. */
const unlisted = Object.entries(foundFiles).flatMap(([file, json]) => {
  const name = /\/design-systems\/([^/]+)\/design-system\.json$/.exec(file)?.[1];
  return name && json.listed === false ? [name] : [];
});

/** Folder names of the found design systems whose library is a git clone, which a fresh checkout lacks. */
const gitSources = Object.entries(foundFiles).flatMap(([file, json]) => {
  const name = /\/design-systems\/([^/]+)\/design-system\.json$/.exec(file)?.[1];
  return name && json.source?.kind === 'git' ? [name] : [];
});

/** The loaders of the found design systems, by folder name, sorted. */
const foundLoaders: MapLoaders = Object.fromEntries(
  Object.entries(foundMaps)
    .flatMap(([file, load]) => {
      const name = /\/design-systems\/([^/]+)\/components\.ts$/.exec(file)?.[1];
      return name ? [[name, load] as const] : [];
    })
    .sort(([a], [b]) => a.localeCompare(b)),
);

/**
 * The design systems this builder can edit (ADR 27). The hand-written adapters are named here, first. A
 * design system described by a folder in `design-systems/` needs no line: it is found, after them. Catalogs
 * are found on disk too. Everything is loaded lazily, so a screen only downloads the design system it uses.
 */
export const designSystems = createDesignSystemSource({
  catalogs: import.meta.glob('../../../catalogs/*/catalog.json', { import: 'default' }),
  unlisted,
  gitSources,
  // The built MCP App preview holds the catalogs it was built with; a reload doesn't change them
  ...(!import.meta.env.DEV && { refresh: 'run `pnpm build:preview` and restart the MCP server' }),
  maps: {
    mantine: async () => {
      const [{ mantineMap }, styles] = await Promise.all([
        import('@screen-builder/adapter-mantine/components'),
        import('@mantine/core/styles.css?inline'),
      ]);
      return { componentMap: mantineMap, frameCss: styles.default };
    },
    shadcn: async () => {
      const [{ shadcnMap }, styles] = await Promise.all([
        import('@screen-builder/adapter-shadcn/components'),
        import('@screen-builder/adapter-shadcn/frame.css?inline'),
      ]);
      return { componentMap: shadcnMap, frameCss: styles.default };
    },
    ...foundLoaders,
  },
});
