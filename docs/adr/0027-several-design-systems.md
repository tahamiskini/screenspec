# 27. Several design systems at once

Status: **proposed** (draft for review, not accepted) · Date: 2026-12-11

## Context

ADR 3 keeps every design-system name out of the core, so adding one "means writing an adapter, a curation
file and a component map". That rule holds in the code. But two places still assume there is **exactly one**
catalog at run time, which is a different thing from naming one:

- **The builder.** `apps/builder/src/catalog.ts` imports `catalogs/mantine@9.9.0/catalog.json` and
  `mantineMap` directly, and about ten files import `catalog` or `componentMap` from it as module-level
  values. The dev API in `apps/builder/vite.config.ts` validates every save against that one path.
- **The MCP server.** It takes one `--catalog` and validates every screen against it (DESIGN.md §18, open
  question 2). A screen saved for another design system would show a `catalog_mismatch` issue.

The CLI is already almost there: `validate`, `export` and `diff` read the catalog each screen names from
`--catalogs`, and `extract` picks an adapter from the `SOURCES` registry by `--ds`.

So a shadcn/ui adapter added today could extract a catalog, but the builder couldn't edit its screens and
the MCP server couldn't serve them. This ADR plans the change before any code is written.

## Decision

Do it in two steps, so ADR 3's test still means something.

**Step 1: several catalogs, no new design system.** Make the builder, its dev API and the MCP server work
with every catalog in `catalogs/`, choosing one per screen from the screen's `designSystem` field (ADR 13
already pins every spec to `name@version`). Prove it with a second, tiny fixture catalog in the tests, not
with a real design system.

**Step 2: the shadcn/ui adapter.** Its diff then touches only `packages/adapter-shadcn`, one line in the
CLI's `SOURCES`, one line in the builder's component map registry, the boundary rules and the generated
catalog. Anything else it needs is recorded as a design flaw, as ADR 3 asks.

### Builder

- **Which catalogs exist.** The builder lists `catalogs/*/catalog.json` with Vite's
  `import.meta.glob(..., { import: 'default' })`, which is lazy: each catalog becomes its own chunk, loaded
  only when a screen needs it. Vite picks up a new catalog folder without a config change.
- **Component maps come from a registry**, because they are code (React components), not data that can be
  found on disk. `apps/builder/src/design-systems.ts` maps a design system name to a lazy loader:
  `{ mantine: () => import('@screen-builder/adapter-mantine/components') }`. Lazy, so a Mantine screen never
  downloads shadcn's components and their CSS, and the other way round. A static (eager) registry was simpler
  but loads every design system's code and global styles into every page.
- **A map serves every version of its design system.** Maps are keyed by name (`mantine`), catalogs by
  `name@version`. The builder offers a catalog for new screens only if a map is registered for its name.
- **Loading** goes through TanStack Query (`['design-system', 'mantine@9.9.0']`, never stale), because it
  is asynchronous and the guide forbids hand-written loading effects. The result is
  `{ catalog, componentMap }`.
- **The catalog moves from a module into context.** `catalog.ts` goes away. `EditorProvider` takes
  `catalog` and `componentMap` as props and keys itself by `name@version`, so opening a screen of another
  design system creates a fresh store instead of syncing state. Components read them with a
  `useDesignSystem()` hook; pure helpers (`drop-target.ts`, `new-node.ts`, `export-file.ts`) take them as
  arguments. The live view page does the same from the screen it shows.
- **Opening a screen:** load the spec, read `designSystem`, load that catalog and map, then mount the editor.
  If the catalog or the map is missing, the editor shows a plain message instead of the canvas ("This screen
  uses acme 2.0. There is no `catalogs/acme@2.0` here." or "...no component map is registered for acme"),
  and the rest of the builder keeps working.
- **New screen:** with one usable catalog, nothing changes. With more than one, _New_ asks which design
  system, defaulting to the one last used. Each design system offers its newest catalog version; older
  versions stay for screens pinned to them (ADR 13).
- **The screen list** already returns each screen's design system (`GET /api/screens`); the _Open_ menu
  shows it next to the title.
- **CSS is the hard part.** The builder's own panels use Mantine, and the canvas renders in the same document
  (DESIGN.md §10). shadcn/ui needs Tailwind, whose reset (preflight) restyles every element on the page,
  Mantine's panels included. Lazy loading doesn't help once both are loaded. See open question 1.

### Dev API

The dev API validates each save against **the catalog the saved spec names**, read from `catalogs/` on the
server and cached by `name@version`. The function that does this, `readCatalog(catalogsDir, id)`, moves
from the CLI into `screens-store` (it is file access, and the builder, the CLI and the MCP server all need
it; `screens-store` already depends on `catalog`, so no boundary changes). A spec naming a catalog that
doesn't exist is still saved; the reply carries one `designSystem` issue saying which catalog is missing,
like any other issue (saves never block, DESIGN.md §11).

### MCP server

Two ways to serve several design systems:

|                     | One server per catalog (today)                                                    | One server, several catalogs                            |
| ------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Setup               | One `.mcp.json` entry per design system                                           | One entry: `--catalogs catalogs --screens screens`      |
| `list_screens`      | Every server lists every screen; others show `catalog_mismatch`, or need a filter | Each screen validated against its own catalog           |
| What the agent does | Guesses which server owns a screen; the same tool names appear twice              | Reads `designSystem` from `get_screen`, passes it on    |
| Code change         | A screen filter by design system                                                  | Per-call catalog choice; `--catalogs` option            |
| Start-up            | Each loads one JSON file                                                          | Loads every catalog's JSON (small; still no TypeScript) |

**Recommendation: one server, several catalogs.** A screen already says which catalog it needs, so the
server can pick it; making the agent pick a server instead adds a step it can get wrong. Concretely:

- `--catalogs <folder>` loads every catalog in it. `--catalog <folder>` keeps working and means "only this
  one", so existing setups don't break.
- `list_screens` adds each screen's design system; issue counts use its own catalog.
- `get_screen` and `validate_spec` use the catalog the spec names. A missing catalog is an issue, not an
  error.
- `list_components` and `get_component` get an optional `designSystem` argument (`"mantine"` or
  `"mantine@9.9.0"`; a bare name means its newest version). With one design system loaded it can be left out,
  so today's calls still work; with several, leaving it out returns an error listing the choices.
- The server instructions name every loaded design system.

### CLI

- `SOURCES` in `packages/cli/src/sources.ts` gets one entry per adapter:
  `shadcn: { source: shadcn }` (no `storybook`, see below). The CLI then depends on the new adapter package,
  so `tooling/boundaries.test.ts` allows `cli → adapter-shadcn`.
- `pnpm extract` runs `--ds mantine` only; add `pnpm extract:shadcn`, or make `--ds` accept several names.
- `agent-docs` writes the server line with `--catalogs` and lists the design systems found.
- `validate`, `export`, `schema`, `diff` and the upgrade check already work per catalog. Nothing else
  changes.

### The second adapter: shadcn/ui

shadcn/ui is the most different source (ADR 3): there is no package to install. Its CLI copies component
source files into a project, variants come from `cva`, and there is no semver. The minimum:

- **Acquire:** the component files, added with the shadcn CLI at a pinned registry version, committed inside
  `packages/adapter-shadcn/ui/`, with the Tailwind setup they need. **Identify:** name `shadcn`, version the
  style name plus a hash of those files (ADR 13), source `local:@/components/ui`.
- **Extract** with `extract-ts`, as for Mantine. `VariantProps<typeof buttonVariants>` resolves to plain
  string unions, so variants should come out as closed lists. Props also extend the native element's props
  (`ComponentProps<'button'>`), hundreds of them.
- **Curation:** five components to start (Button, Badge, Input, Label, Card with CardHeader, CardTitle,
  CardContent, CardFooter as its parts, with containment), an allow-list of props that hides the DOM ones,
  categories and descriptions.
- **Component map:** a browser-safe entry, `@screen-builder/adapter-shadcn/components`, like Mantine's.
  `provider` is a wrapper element carrying the theme's CSS variables.
- **No Storybook.** `storybook-source` already falls back to the curation file's list, so skipping it
  proves that path too. A shadcn Storybook can come later.
- **Likely core change: imports.** `componentImport` builds every import from one npm source
  (`@mantine/core`) plus a symbol. shadcn has one module per component (`@/components/ui/button`), and
  compound parts are separate exports, not `Card.Header`. The IR probably needs an optional per-component
  module (an `irVersion` bump). This is the kind of flaw ADR 3 asks to record; doing it in step 1 keeps
  step 2 clean.

### Tests

- **Boundaries:** `tooling/boundaries.test.ts` gets the `adapter-shadcn` rule (`catalog`, `extract-ts`) and
  `cli`/`builder` may depend on it. Nothing else changes, which is itself the check that the core stays
  neutral.
- **A second fixture catalog:** `packages/spec/src/testing/` gets a tiny `acme@1.0.0` catalog next to the
  existing one, with a different component set. A builder test gives it a component map of plain HTML
  elements, so no second real design system is needed for step 1.
- **Builder:** open a Mantine screen, then an acme screen, and check the component list, props panel and
  canvas show the second catalog's components; undo history doesn't carry over; a screen naming a missing
  catalog shows the message and the rest of the builder works; _New_ offers both.
- **Dev API:** saving specs of both design systems validates each against its own catalog; an unknown one
  saves with one `designSystem` issue.
- **MCP contract tests:** a screens folder with one screen per catalog; `list_screens` shows no
  `catalog_mismatch`; `get_component` without `designSystem` errors with the choices when two are loaded and
  works when one is.
- **Step 2:** the shadcn adapter gets golden tests (raw and curated catalog), a component map test (every
  catalog component has an entry and the other way round), and a golden TSX export compiled in the builder's
  typecheck, like Mantine's.

## Alternatives considered

- **One MCP server per catalog** (today's default): see the table above.
- **Eager component map registry:** simpler, but every page loads every design system's code and styles.
- **A catalog list from the dev API** (`GET /api/catalogs`) instead of `import.meta.glob`: the live view and
  any static build would need the dev API just to render, and the maps still have to be bundled anyway.
- **Ship shadcn first and fix what breaks:** the adapter's diff would mix new-design-system work with
  multi-catalog plumbing, and ADR 3's "touches only its adapter" test would say nothing.

## Consequences

- The builder's `catalog.ts` and its module-level `catalog` disappear; every reader gets it from context or
  an argument. That is the bulk of step 1.
- `.mcp.json` and `agent-docs` blocks move to `--catalogs`; old `--catalog` setups keep working.
- The dev API, the MCP server and the CLI read catalogs the same way, from one function in `screens-store`.
- Until open question 1 is settled, a second design system with global CSS can't render in the builder.

## Open questions

1. **Style isolation.** Options: (a) move the canvas into an iframe (DESIGN.md §10 already lists it for v2),
   which isolates styles fully but means dnd-kit drags and the measured overlay must cross the frame; (b) keep
   one document, load Tailwind without its global reset, inside a cascade layer and scoped to the canvas;
   (c) Shadow DOM, which Mantine's portals (menus, popovers) handle badly. Suggested: a short spike of (b)
   first, with (a) as the fallback.
2. **Old catalog versions in the builder.** A screen pinned to `mantine@9.8.0` validates against that catalog
   but renders with the installed Mantine's map. Show a note "pinned to 9.8.0, rendered with 9.9.0, run
   `pnpm cli diff`", or refuse to edit until upgraded?
3. **The IR import change** above: accept it as part of step 1, or find a way to express shadcn's imports
   in today's IR?
4. **Should a screen ever change design system** in the builder? Suggested no: a new screen is the way, since
   almost no props carry over.
