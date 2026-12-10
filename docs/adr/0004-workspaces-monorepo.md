# 4. A pnpm workspaces monorepo

Status: accepted · Date: 2026-12-09 · Revised: 2026-12-10

## Context

Pluggability depends on boundaries: shared packages must not know about any design system, and the MCP server must not pull in the TypeScript compiler.

## Decision

One repository with packages `catalog`, `spec`, `extract-ts`, `storybook-source`, `adapter-mantine`, `screens-store`, `cli`, `mcp-server`, and the apps `apps/builder` and `apps/storybook`. Allowed dependencies are declared in each `package.json`.

## Alternatives considered

One package with folders (simpler, but boundaries kept by convention only).

## Consequences

More configuration up front. Boundary violations become import errors instead of review comments.
