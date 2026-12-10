#!/usr/bin/env node
// Starts the MCP server on stdio. stdout carries only protocol messages; every log goes to stderr.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { Catalog } from '@screen-builder/catalog';
import { createFileStore } from '@screen-builder/screens-store';
import { SUPPORTED_IR_VERSION, validate } from '@screen-builder/spec';
import { parseConfig } from './config.ts';
import { createServer } from './server.ts';

const config = parseConfig(process.argv.slice(2), process.cwd());
if (!config.ok) {
  console.error(config.error);
  process.exit(2);
}

const catalogFile = path.join(config.value.catalogDir, 'catalog.json');
let catalog: Catalog;
try {
  catalog = JSON.parse(readFileSync(catalogFile, 'utf8')) as Catalog;
} catch (error) {
  console.error(`Can't read the catalog at ${catalogFile}: ${(error as Error).message}`);
  process.exit(1);
}
if (catalog.irVersion !== SUPPORTED_IR_VERSION) {
  console.error(
    `${catalogFile} uses catalog format ${String(catalog.irVersion)}, but this server reads format ${SUPPORTED_IR_VERSION}. Re-run the extract command.`,
  );
  process.exit(1);
}

const store = createFileStore({
  dir: config.value.screensDir,
  validate: (spec) => validate(spec, catalog),
});
await createServer({ catalog, store }).connect(new StdioServerTransport());
console.error(
  `screen-builder MCP: ${catalog.designSystem.name} ${catalog.designSystem.version}, screens in ${config.value.screensDir}`,
);
