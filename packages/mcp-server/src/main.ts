#!/usr/bin/env node
// Starts the MCP server on stdio. stdout carries only protocol messages; every log goes to stderr.
import { readFileSync } from 'node:fs';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { Catalog } from '@screen-builder/catalog';
import {
  createFileStore,
  createLookupValidator,
  listCatalogIds,
  readCatalog,
  readCatalogFolder,
} from '@screen-builder/screens-store';
import { createBrowserTools } from './browser.ts';
import { findCatalog } from './catalog-set.ts';
import { parseConfig } from './config.ts';
import { createServer } from './server.ts';

const config = parseConfig(process.argv.slice(2), process.cwd());
if (!config.ok) {
  console.error(config.error);
  process.exit(2);
}
const { catalogsDir, catalogDir, screensDir, allowWrites, previewFile, browser } = config.value;

const catalogs: Catalog[] = [];
if (catalogDir) {
  const loaded = readCatalogFolder(catalogDir);
  if (!loaded.ok) {
    console.error(loaded.error);
    process.exit(1);
  }
  catalogs.push(loaded.value);
}
if (catalogsDir) {
  const ids = listCatalogIds(catalogsDir);
  if (ids.length === 0) {
    console.error(`No catalogs in ${catalogsDir}. Run \`pnpm extract\` first.`);
    process.exit(1);
  }
  for (const id of ids) {
    const loaded = readCatalog(catalogsDir, id);
    if (!loaded.ok) {
      console.error(loaded.error);
      process.exit(1);
    }
    catalogs.push(loaded.value);
  }
}

let previewHtml: string | undefined;
if (previewFile) {
  try {
    previewHtml = readFileSync(previewFile, 'utf8');
  } catch (error) {
    console.error(
      `Can't read the preview file ${previewFile}: ${(error as Error).message}\nBuild it with \`pnpm build:preview\`.`,
    );
    process.exit(1);
  }
}

const store = createFileStore({
  dir: screensDir,
  validate: createLookupValidator((id) => findCatalog(catalogs, id)),
});
const browserTools = browser && previewFile ? createBrowserTools(previewFile) : undefined;
const server = createServer({
  catalogs,
  store,
  allowWrites,
  ...(previewHtml !== undefined && { previewHtml }),
  ...(browserTools !== undefined && { browser: browserTools }),
});
if (browserTools) {
  server.server.onclose = () => void browserTools.close();
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => void browserTools.close().finally(() => process.exit(0)));
  }
}
await server.connect(new StdioServerTransport());
console.error(
  `screen-builder MCP: ${catalogs.map((c) => `${c.designSystem.name} ${c.designSystem.version}`).join(', ')}; screens in ${screensDir}${allowWrites ? ' (writes allowed)' : ''}${previewHtml === undefined ? '' : ' (preview on)'}${browserTools === undefined ? '' : ' (browser on)'}`,
);
