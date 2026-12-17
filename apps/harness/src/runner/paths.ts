import path from 'node:path';

/** The repository root, where `screens/`, `catalogs/` and `harness-results/` live. */
export const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..');

/** The folder of template apps, one per design system name. */
export const TEMPLATES_DIR = path.resolve(import.meta.dirname, '../../templates');

/** The MCP server's entry point, started by the MCP condition. */
export const MCP_MAIN = path.join(REPO_ROOT, 'packages/mcp-server/src/main.ts');

/** The preview file `pnpm build:preview` writes: the design picture of the visual check is taken from it. */
export const PREVIEW_FILE = path.join(REPO_ROOT, 'apps/builder/dist-preview/preview.html');
