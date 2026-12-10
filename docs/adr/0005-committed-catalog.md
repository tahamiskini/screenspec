# 5. The generated catalog is committed

Status: accepted · Date: 2026-12-09 · Revised: 2026-12-10

## Context

The builder, MCP server and validator need the catalog. It can be generated at build time and committed, or extracted from `node_modules` when the server starts.

## Decision

Running `extract` writes `catalogs/<ds>@<version>/` (`raw.json`, `catalog.json`, `schema/`, `docs.md`) into the repository. The MCP server only reads these files.

## Alternatives considered

Extract at server start (always fresh, but slow, needs the TS compiler at runtime, and leaves nothing to diff).

## Consequences

A design system upgrade shows up as a reviewable diff of both the raw and the curated catalog (scenario 5). The catalog can drift from `node_modules` until `extract` is re-run. `packages/cli/src/extract.test.ts` fails when it is out of date. `raw.json` holds one line per extracted prop rather than the full IR, which keeps it small (53 KB for three components instead of 758 KB).
