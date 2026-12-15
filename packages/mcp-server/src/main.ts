#!/usr/bin/env node
// Starts the MCP server on stdio. stdout carries only protocol messages; every log goes to stderr.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { Catalog } from '@screen-builder/catalog';
import {
  createFileStore,
  createLookupValidator,
  listCatalogIds,
  readCatalog,
  readCatalogFolder,
} from '@screen-builder/screens-store';
import { findCatalog } from './catalog-set.ts';
import { parseConfig } from './config.ts';
import { createServer } from './server.ts';

const config = parseConfig(process.argv.slice(2), process.cwd());
if (!config.ok) {
  console.error(config.error);
  process.exit(2);
}
const { catalogsDir, catalogDir, screensDir, allowWrites } = config.value;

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

const store = createFileStore({
  dir: screensDir,
  validate: createLookupValidator((id) => findCatalog(catalogs, id)),
});
await createServer({ catalogs, store, allowWrites }).connect(new StdioServerTransport());
console.error(
  `screen-builder MCP: ${catalogs.map((c) => `${c.designSystem.name} ${c.designSystem.version}`).join(', ')}; screens in ${screensDir}${allowWrites ? ' (writes allowed)' : ''}`,
);
