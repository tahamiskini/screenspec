# 15. pnpm, TypeScript 6, Vitest and Biome

Status: accepted · Date: 2026-12-09 · Revised: 2026-12-10

## Context

The monorepo needs a workspace manager, a test runner and lint/format tooling. The extractor needs the TypeScript compiler API.

## Decision

pnpm workspaces (strict dependency isolation), TypeScript 6.x (the JavaScript compiler API; 7.x is the native port), Vitest, Biome. Every dependency version is pinned exactly.

**No build step for internal packages.** Each package exports its `src/index.ts` directly. Node 24 runs TypeScript by stripping types, so the code uses only erasable syntax (`erasableSyntaxOnly`: no enums, namespaces or parameter properties) and imports with `.ts` extensions. Vite and Vitest read the same sources. A package gets a build only if it's ever published.

Versions at M0 (2026-12-10): Node 24, pnpm 11.11.0, TypeScript 6.0.3, Vitest 5.1.2, Biome 2.6.10, `@types/node` 24.19.4.

## Alternatives considered

npm workspaces with ESLint and Prettier.

## Consequences

pnpm 11 is already installed on this machine. Moving to TypeScript 7 later means porting the walker. Package boundaries are checked by `tooling/boundaries.test.ts`, on top of pnpm's isolation. Biome also formats the Markdown docs.
