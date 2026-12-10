# 1. Rewrite the v0 spike

Status: accepted · Date: 2026-12-09

## Context

The first extractor (v0) proved the idea: the generated Button schema matched a hand-written one. But it skipped the catalog stage, mixed Mantine rules into generic code, repeated enums across schemas, had almost no tests, and dropped information silently in `unionToSchema`.

## Decision

Treat v0 as a throwaway spike. Rebuild on the design in DESIGN.md. Keep what v0 taught: the real Mantine API (variant comes from `StylesApiProps`, `size` includes `compact-*`), that `children` is rarely declared on `<Name>Props`, and that tsc can't catch `variant="neon"`.

## Alternatives considered

Refactor v0 in place (keeps working code, but its structure is the problem). Keep it as is and move on (debt grows with every layer added).

## Consequences

v0 moves to `spike/v0/` in M0 and is deleted after M1. Its findings become fixtures and golden tests.
