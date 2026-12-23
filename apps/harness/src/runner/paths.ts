import path from 'node:path';

/** The repository root, where `screens/`, `catalogs/` and `harness-results/` live. */
export const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..');

/** The folder of template apps, one per design system name. */
export const TEMPLATES_DIR = path.resolve(import.meta.dirname, '../../templates');

/** The MCP server's entry point, started by the MCP condition. */
export const MCP_MAIN = path.join(REPO_ROOT, 'packages/mcp-server/src/main.ts');

/** The preview file `pnpm build:preview` writes: the design picture of the visual check is taken from it. */
export const PREVIEW_FILE = path.join(REPO_ROOT, 'apps/builder/dist-preview/preview.html');

/** What some screens need beyond their spec (ADR 37): a note, a page to start from, checks. */
export const TASKS_DIR = path.resolve(import.meta.dirname, '../../tasks');

/** The recorded answers of Figma's MCP server, one file per screen. Not committed. */
export const FIGMA_DIR = path.resolve(import.meta.dirname, '../../figma');

/** The built MUI Storybook that the `figma-storybook` condition reads. */
export const STORYBOOK_DIR = path.resolve(
  import.meta.dirname,
  '../../storybook-mui/storybook-static',
);
