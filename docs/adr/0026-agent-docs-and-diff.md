# 26. `agent-docs` and `diff`: a marked block, and catalog diffs in `catalog`

Status: accepted · Date: 2026-12-11

## Context

M4 adds two CLI commands. `agent-docs` puts the MCP setup and the agent flow into a project's `AGENTS.md` or
`CLAUDE.md`, a file people also edit. `diff` answers scenario 5: what changed between two catalogs, and which
saved screens break. Both need a decision on where the logic lives and how it behaves.

## Decision

- **A marked block.** `agent-docs` owns the text between `<!-- screen-builder:start -->` and
  `<!-- screen-builder:end -->`. No markers: the block is appended after a blank line. Markers: only the text
  from the start marker to the end marker is replaced; every other byte is kept, and the block takes the file's
  line endings (CRLF stays CRLF). One marker without the other is an error, not a guess. Running it twice
  changes nothing, and `--check` exits 1 for a missing or stale block without writing, for CI.
- **Paths in the block** (MCP server, catalog, screens) are relative to the target file's folder only when
  that folder and the path are both inside the screen-builder repository; otherwise they are absolute. A
  project elsewhere would otherwise get a `../../home/...` climb that breaks when the checkout moves. The
  CLI's own messages print a path relative to the current directory only when it is inside it.
- **`diffCatalogs` lives in `packages/catalog`.** It reads only IR types, depends on nothing, and is not about
  specs. `spec` and the CLI depend on `catalog`, so both can use it. It resolves `ref` types before comparing
  and ignores descriptions, examples and origins: those don't change whether a spec is valid.
- **Which screens break** is decided in the CLI (it reads the screens folder): a screen counts only if it is
  clean against the old catalog and has issues against the new one. Both checks pin the spec to the catalog
  being used, so the version number alone never counts as an issue. Screens that were already broken are listed
  as skipped, not blamed on the upgrade. Exit codes: 0 nothing breaks, 1 a screen breaks, 2 usage.

## Alternatives considered

Generating the whole `AGENTS.md` (would overwrite people's own rules). A separate file imported from
`AGENTS.md` (not every agent follows imports). Putting `diffCatalogs` in `spec` next to the validator (it would
tie a catalog comparison to the spec format). Diffing the committed `raw.json` and `catalog.json` with plain
`git diff` (it shows text, not which props a spec can still use).

## Consequences

The block's wording is part of the CLI, so changing it makes every project's `--check` fail until they rerun
the command. That is the intent. `diffCatalogs` tests use small catalogs inside `catalog`, because that package
can't import the spec package's fixture catalog.
