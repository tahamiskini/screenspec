import { createDesignSystemSource } from './design-system-source.ts';

/**
 * The design systems this builder can edit (ADR 27). The one place that names them: adding a design system
 * adds one line to `maps`. Catalogs are found on disk, so a new `catalogs/<name>@<version>` folder needs no
 * change. Both are loaded lazily, so a screen only downloads the design system it uses.
 */
export const designSystems = createDesignSystemSource({
  catalogs: import.meta.glob('../../../catalogs/*/catalog.json', { import: 'default' }),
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
  },
});
