# 23. Code-level patterns

Status: accepted · Date: 2026-12-10

## Context

The architecture (packages, pipeline, IR) is decided, but not how the code inside the packages is written:
how errors are reported, how untrusted input is checked, how the spec tree is walked and addressed, and how
tests swap out the file system.

## Decision

- **Functions and plain data.** No classes, except error types. Data is JSON-shaped so it can be saved,
  sent over MCP and compared in tests.
- **Errors: values for expected problems, throw for bugs.** Domain problems are return values: `SpecIssue[]`,
  `CurationReport`, and `Result<T, E> = { ok: true; value: T } | { ok: false; error: E }` for operations
  like loading a screen (`not_found`, `invalid_json`). Bugs and a broken environment (a missing catalog at
  start-up, a disk error) throw. No result library.
- **Zod at the edges.** MCP tool arguments, HTTP bodies and config files are parsed with Zod (the MCP
  TypeScript SDK defines tool inputs with it). Screen specs keep using our own validator, which gives better
  errors and knows the catalog.
- **One spec walker.** A visitor over regions, nodes and slots that tracks the path. The validator, exports
  and edit helpers use it instead of each walking the tree.
- **Nodes are addressed by id in commands and by path in issues.** Issues carry both.
- **Node ids are short counters per screen** (`n1`, `n2`, ...). The id generator is passed in, so tests get
  predictable ids.
- **Typed dispatch tables.** Handlers per kind are `Record<Kind, Handler>`, so adding a kind without a
  handler is a compile error.
- **Dependencies are passed in.** For example, `ScreensStore` is an interface with a file implementation and
  an in-memory one for tests.
- **Only `index.ts` is public.** Packages export a single entry point; no deep imports.
- **Files** are `kebab-case.ts`; React component files are `PascalCase.tsx`.
- **The MCP server logs only to stderr**, because stdout carries the protocol.

## Alternatives considered

Throw everywhere (simpler signatures, but TypeScript can't show which errors can happen). `Result`
everywhere, neverthrow style (explicit, but boilerplate on every call). Valibot (smaller, but needs adapting
to the MCP SDK). Hand-written input checks (more code). Random ids (unreadable diffs, flaky tests). Classes
with methods (harder to serialize and test).

## Consequences

Zod is a dependency of `mcp-server`, `cli` and the builder's dev API, not of `catalog` or `spec`. The spec
walker is built in M1, before the validator needs it.
