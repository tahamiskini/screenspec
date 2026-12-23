# Screen Builder: design (v1)

Status: **approved** on 2026-12-10. Changes after this go through a new or revised ADR.
Decisions are recorded one per file in [`docs/adr/`](adr/). This document describes how they fit together.

Revision 2 (2026-12-10): v1 now follows the project brief. It adds the visual builder, Storybook input, saved
screens served over MCP, and exports. shadcn/ui and the accuracy harness move to v2.

## 1. What v1 is

A visual screen builder on top of a real design system, with a handoff to AI coding agents.

1. **Adapters** read a design system's TypeScript types. **Storybook** adds the component list, categories,
   descriptions and examples. Together they produce a design-system-neutral **catalog**: every component, its
   props, its slots and its nesting rules.
2. **Curation** applies a small, reviewed overrides file per design system.
3. The **builder** lets a PM or designer pick components from the catalog, place them in a predefined
   layout, and set their props through generated controls. Screens are saved as JSON **screen specs**.
4. A **validator** checks every spec against the catalog, live in the builder and on save, and returns errors
   people and agents can act on.
5. **Emitters** turn the catalog into JSON Schema, and turn a screen into Markdown or TSX.
6. An **MCP server** exposes saved screens, the catalog and the validator to AI coding agents, so they can
   read a screen and implement it with the real components and props.

v1 supports **Mantine**. The catalog, spec, validator, builder and MCP server never name a design system, so
adding one means writing an adapter, a curation file and a component map (§4).

### Not in v1 (v2 candidates)

- **shadcn/ui adapter.** It's the planned proof that the design is pluggable.
- **Accuracy harness.** It measures whether agents make fewer mistakes with the MCP server.
- Rendering screens inside a chat as an MCP App.
- Agents writing screens through MCP (`save_screen`). In v1 the builder is the only writer.
- Style props (`p`, `m`, `w`, ...), responsive props, theming.
- Multi-user editing, accounts, a hosted backend.

## 2. Users and scenarios

There are two users. **People** (PMs, UX designers) build screens in the builder. **AI coding agents**
implement them through MCP. Developers and reviewers benefit from both.

| #   | Scenario                                                       | v1 coverage                                                                                                                                                         |
| --- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | A PM wants a screen without writing code                       | **Core.** The builder, with layouts, generated controls and save.                                                                                                   |
| 2   | Design-to-code handoff is manual and misread                   | **Core.** The agent reads the exact spec through `get_screen` and implements it with real components and props.                                                     |
| 3   | The agent invents props or values (`variant="danger-outline"`) | **Core.** `get_component` gives exact values, and `validate_spec` rejects mistakes with a suggestion.                                                               |
| 4   | Reviewing a small spec instead of 400 lines of code            | Yes. Specs are small JSON, and the Markdown export makes them readable.                                                                                             |
| 5   | The design system changes and nobody knows what broke          | Yes. Specs are pinned to a catalog version, the committed catalog shows the diff, and `pnpm cli diff <old> <new>` lists the catalog changes and the broken screens. |

## 3. Deliverables

The brief's three deliverables come first. Everything else supports them.

| Deliverable                                             | Done when                                                                                                                 |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **1. Builder app**                                      |                                                                                                                           |
| Component catalog from Storybook and TypeScript         | The builder's component list, categories and descriptions come from the generated catalog, never from a hand-written list |
| Canvas with live components in layouts                  | 3 predefined layouts. Real Mantine components render. One broken component doesn't crash the canvas                       |
| Generated props panel                                   | Every control is derived from the catalog's prop types. Props that can't be edited say why                                |
| Save and load                                           | Screens are saved to `screens/` as JSON and load back identically                                                         |
| **2. Screen specification**                             |                                                                                                                           |
| Spec format and validator                               | Errors with paths, allowed values and suggestions. Table-driven tests                                                     |
| JSON Schema generated from prop definitions             | Golden tests. It accepts and rejects the same fixtures as the validator                                                   |
| Markdown export                                         | Golden tests. Readable by people and agents                                                                               |
| **3. MCP server**                                       | `list_screens`, `get_screen`, `list_components`, `get_component`, `validate_spec`, usable from Claude Code                |
| **Supporting**                                          |                                                                                                                           |
| Catalog IR, Mantine adapter, Storybook source, curation | 10 components and their compound parts, with golden tests. Unused overrides fail the build                                |
| TSX export and live view page                           | A saved screen exports to a compiling `.tsx` file and opens at a read-only URL                                            |
| CLI                                                     | `extract`, `validate`, `export`, `diff`, `agent-docs`                                                                     |
| README                                                  | Architecture diagram, demo GIF, a Claude Code session implementing a saved screen, limitations, credits and licenses      |

## 4. Architecture

```
            ┌─────────────────────┐        ┌──────────────────────┐
 Mantine →  │ adapter-mantine     │        │ storybook-source     │ ← our Storybook (stories)
 (.d.ts)    │ acquire, discover   │        │ list, categories,    │
            └─────────┬───────────┘        │ descriptions, args   │
                      ▼                    └──────────┬───────────┘
            ┌─────────────────────┐                   │
            │ extract-ts          │  TS type → IR     │
            └─────────┬───────────┘                   │
                      ▼  raw catalog                  │
            ┌─────────────────────────────────────────▼──┐
            │ catalog   enrich → normalize → curate → emit│
            └─────────┬──────────────────────────────────┘
                      ▼  committed: catalogs/<ds>@<version>/
     ┌────────────────┼─────────────────────────────┐
     ▼                ▼                             ▼
┌─────────┐    ┌──────────────┐  save/load  ┌──────────────┐  read  ┌────────────┐
│ spec    │◀───│ apps/builder │────────────▶│ screens/     │◀───────│ mcp-server │◀── AI agent
│ validate│    │ canvas, props│  (dev API)  │ *.screen.json│        │ (stdio)    │
│ ops     │◀───│ panel, export│             └──────────────┘        └─────┬──────┘
│ export  │    └──────────────┘                                           │
└─────────┘◀──────────────────────────────────────────────────────────────┘
```

### Packages

A pnpm workspace. Arrows are the only allowed dependencies, enforced by each package's `package.json`.

| Package                       | Responsibility                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Depends on                                                                                                            |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `packages/catalog`            | IR types, enrichment, normalization, curation engine, catalog emitters                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | nothing                                                                                                               |
| `packages/spec`               | Spec format, layouts, validator, pure edit operations, Markdown and TSX export                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `catalog`                                                                                                             |
| `packages/extract-ts`         | Walks TypeScript types and produces IR types                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `catalog`, `typescript`                                                                                               |
| `packages/storybook-source`   | Reads a built Storybook index and its story files. Returns components, categories, descriptions, example args                                                                                                                                                                                                                                                                                                                                                                                                                                               | `catalog`, `typescript`, `zod`                                                                                        |
| `packages/adapter-mantine`    | Acquire, discover and identify Mantine. Its curation file and its component map                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `extract-ts`                                                                                                          |
| `packages/adapter-shadcn`     | The committed shadcn/ui components, identified by style and hash. Its curation file and its component map                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `extract-ts`                                                                                                          |
| `packages/adapter-generic`    | Reads any `design-systems/<name>/design-system.json` (ADR 34): the Zod schema, the generated `props.ts` and `components.ts`, the source, the component map and the stack emitter. `/npm` (Node) lists and installs packages with pnpm (ADR 34); `/git` (Node) lists tags and clones a git source with the user's own git sign-in (ADR 36); `/inspect` (Node) reads a library folder's exports and props; `/suggest` (browser safe) turns that into the wizard's suggestions: allowed values, parts, providers, open decisions and the four component states | `catalog`, `extract-ts`, `typescript`, `zod`                                                                          |
| `packages/check-kit`          | The shared checks a design system must pass (catalog, component map, TSX export, imports), with results that say what to fix                                                                                                                                                                                                                                                                                                                                                                                                                                | `catalog`, `spec`, `typescript`                                                                                       |
| `packages/screens-store`      | Reads, writes and lists `screens/*.screen.json`. Safe file names                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `spec`                                                                                                                |
| `packages/screenshot`         | Pictures of screens in headless Chromium (Playwright): the preview file handed a spec, and a URL. The pure comparison (`/compare`, pixelmatch): share of differing pixels, regions, diff and side-by-side PNGs (ADR 35)                                                                                                                                                                                                                                                                                                                                     | `catalog` and `spec` (types), `pixelmatch`, `pngjs`, `playwright`                                                     |
| `packages/cli`                | `extract`, `validate`, `export`, `schema`, `diff`, `agent-docs`, `screenshot`, `compare`                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | everything above                                                                                                      |
| `packages/mcp-server`         | Loads a committed catalog and the screens folder, serves the tools                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `catalog`, `spec`, `screens-store`, `screenshot`, `zod`, MCP SDK and `ext-apps`                                       |
| `apps/builder`                | Vite + React builder. A dev API middleware for save and load, and for the design-system wizard (`server/`, with its write guard). Live view route. The single-file MCP App preview (`preview.html`)                                                                                                                                                                                                                                                                                                                                                         | `catalog`, `spec`, `screens-store`, `screenshot`, component maps, `adapter-generic`, `cli` (dev API only), `ext-apps` |
| `apps/storybook`              | Stories for the catalog's Mantine components: the "design system documented in Storybook"                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Mantine, Storybook                                                                                                    |
| `apps/demo`                   | Screens implemented from saved specs through the MCP server, as an agent writes them; a small Vite app (`pnpm --filter @screen-builder/demo dev`, port 5190) serves them for the visual check, with a deliberately broken login copy                                                                                                                                                                                                                                                                                                                        | Mantine                                                                                                               |
| `apps/harness`                | The accuracy harness (ADR 31): the runner, and the parser that reads an agent's TSX back into a spec to score it against the saved screen                                                                                                                                                                                                                                                                                                                                                                                                                   | `catalog`, `spec`, `screens-store`, `screenshot`, adapters, `typescript`                                              |
| `apps/harness/templates/*`    | The small Vite apps (Mantine, shadcn/ui, MUI) each harness run starts from; they belong to the harness                                                                                                                                                                                                                                                                                                                                                                                                                                                      | their design system                                                                                                   |
| `apps/harness/storybook-mui`  | A Storybook of the MUI components the comparison tasks use; the harness serves its docs over MCP to the `figma-storybook` condition (ADR 37)                                                                                                                                                                                                                                                                                                                                                                                                                | MUI                                                                                                                   |
| `design-systems/*`            | A design system described by `design-system.json`, with its generated `props.ts` and `components.ts` and optional `frame.tsx` and `adapter.ts`. Found, not registered (ADR 34). `"listed": false` keeps it out of the builder's new-screen list                                                                                                                                                                                                                                                                                                             | `catalog`, `adapter-generic`, its library                                                                             |
| `fixtures/kite-ui`            | A tiny component library that stands in for a team's own library repository; `design-systems/kite` describes it (unlisted); its example screen is `fixtures/screens/kite-profile.screen.json`                                                                                                                                                                                                                                                                                                                                                               | React                                                                                                                 |
| `fixtures/acme-design-system` | A realistic small team library (`@acme/design-system`: `Button`, `TextField`, `Card` with three parts, `Badge`, `Alert`, a `ThemeProvider` with CSS variable tokens, one stylesheet, `clsx`), built to `dist/`, which is committed and kept equal to a fresh build by `tooling/acme-dist.test.ts`; `design-systems/acme` describes it, its example screens are `fixtures/screens/acme-sign-up.screen.json` and `acme-account.screen.json`, and `apps/demo` has both as pages (ADR 36)                                                                       | React, `clsx`                                                                                                         |

Rules:

- **Only adapter packages, `design-systems/*`, `fixtures/*`, `apps/storybook`, `apps/demo` and `apps/harness` (with its templates) name a design system.** The CLI and the builder register
  hand-written adapters and component maps, and find the folders in `design-systems/` without being told. Nothing in `catalog`, `spec`, `extract-ts`, `storybook-source`,
  `screens-store` or `mcp-server` may.
- **The builder reaches `cli` only from its dev API.** `apps/builder/server/` (Node side, not part of the browser bundle) imports
  the CLI's `design-systems`, `check`, `extract`, `upgrade`, `storybook` and `paths` modules, so the wizard runs the same
  extraction, checks and upgrade report as the terminal. The browser code imports only types from `cli`, and
  `adapter-generic/suggest`.
- **`storybook-source` is design-system-neutral.** It reads any Storybook, not only `apps/storybook`: a
  company points the CLI at its own built Storybook. It's pure: the CLI reads `index.json` and the story
  files and passes their text in. It works without one too: without a Storybook, the curation file's
  component list is used.
- **`mcp-server` does not depend on `typescript`.** It loads JSON at start-up, so it starts fast and installs
  small.
- **Pure core, effects at the edges.** Reading packages and files, and serving HTTP, happen in adapters,
  `screens-store`, `screenshot` (which starts a browser; its comparison module is pure), the CLI and the
  builder's dev API. Normalization, curation, emitting, validation, edit
  operations and exports are pure functions from data to data.

### Component map (one per design system)

The only design-system-specific code the builder and exporter need. It's plain data plus references:

```ts
export const mantineMap: ComponentMap = {
  designSystem: 'mantine',
  provider: MantineFrameProvider, // wraps the canvas; gets `frameDocument` and `env`
  components: {
    Button: { render: Button, import: { from: '@mantine/core', name: 'Button' } },
    TableThead: {
      render: Table.Thead,
      import: { from: '@mantine/core', name: 'Table', member: 'Thead' },
    },
  },
};
```

`render` is used by the canvas and the live view. `import` is used by the TSX export. Optional builder hints:
`preview` (props and text for the sample in the component list, or `false` for parts that only render inside
their parent), `inline` (a boolean, or a function of the node's props: a Button is inline unless
`fullWidth`), `starter` (what a new node starts with, e.g. a table's head and body rows), `headerCell` (the
header counterpart of a body cell: `TableTd` names `TableTh`) and `bare` (rendered without the canvas wrapper
element, because a table only allows rows and cells inside it; the selected tab and issue stamp of bare nodes
are drawn by one overlay layer from the element's measured box). Adding a body cell that makes its row wider
than the header row also adds a header cell at the same column position (clamped to the header row's length), in the same undo step. Removing a cell leaves the header cell.
A test checks that every
catalog component has an entry and every entry is in the catalog. The map is a separate, browser-safe entry
(`@screen-builder/adapter-mantine/components`), because the adapter's main entry loads the TypeScript
compiler. `screens-store` has a `/browser` entry for the same reason (names and types, no file access).
The builder loads a map lazily from its registry (`apps/builder/src/design-systems.ts`, [ADR 27](adr/0027-several-design-systems.md)),
which names the hand-written maps and finds every `design-systems/*/components.ts` on its own (a design system described by data needs
no line, [ADR 34](adr/0034-adding-a-design-system-through-a-wizard.md)). The registry also supplies the design system's CSS for the canvas frame next to the map; the map's `provider` receives the frame's
document, so its theme, root element and dropdowns live in the frame.

A map may also have a `stack` emitter ([ADR 30](adr/0030-spacing-in-screens.md)): a pure function from a stack's
settings (direction, gap in px, align, wrap, justify, grow) to the tag, attributes and imports the TSX export writes it with
(Mantine's `<Stack gap={16}>` and `<Group gap={16}>`, shadcn/ui's `<div className="flex flex-col gap-4">`). It may also ask for a style
wrapped around each child (`childStyle`), for a stack whose component can't share the space itself. It
lives in its own file in the adapter (`stack.ts`, no React), so the CLI can use it without loading the map.
The builder adds the built-in `@stack` to every loaded design system's catalog and map
(`canvas/builtin-parts.tsx`), so it needs no entry in a design system's own map.

### Generated files (committed)

```
catalogs/
  mantine@9.9.0/
    raw.json           one line per extracted prop (type ← declaring type), before curation
    catalog.json       after enrichment, normalization and curation: what the builder, validator and MCP use
    schema/<Component>.json
    docs.md            readable component reference
screens/
  login.screen.json    saved by the builder, read by the MCP server
```

Committing `raw.json` as well as `catalog.json` means a design system upgrade shows two diffs: what changed
upstream, and how that changed the curated result.

## 5. Catalog IR

```ts
interface Catalog {
  irVersion: 3;
  designSystem: { name: string; version: string; source: string };
  components: Record<string, ComponentDef>;
  /** Named types shared by several props (e.g. a spacing scale), so outputs don't repeat them. */
  types: Record<string, TypeNode>;
  /** The library's own spacing component, for writing a `@stack` in TSX. */
  stack?: {
    import: ImportRef;
    gap: string;
    gapUnit?: number;
    direction?: { prop: string; row: string; column: string };
  };
}

interface ComponentDef {
  name: string; // "Button", "TableThead", "CardSection"
  category?: string; // "Inputs", from the Storybook title "Inputs/Button"
  description?: string;
  module?: string; // where to import it from, when not the design system's `source` (one module per component)
  inline?: true | { unless: string }; // keeps its own width (a button), unless this boolean prop is on
  props: Record<string, PropDef>; // plain data only
  slots: Record<string, SlotDef>; // anything renderable
  containment?: { parents?: string[]; children?: string[] };
  examples: Example[]; // from Storybook stories; used by the builder and get_component
  origin: { file: string; symbol: string; story?: string };
}

interface Example {
  name: string; // story name, e.g. "Primary"
  props: Record<string, Literal>;
  slots?: Record<string, SlotItem[]>;
}

interface PropDef {
  type: TypeNode;
  required: boolean;
  description?: string;
  default?: { value: Literal } | { expression: string }; // 'sm' vs theme.primaryColor
  origin: { declaredIn: string; inherited: boolean };
}

interface SlotDef {
  description?: string;
  required: boolean;
  multiple: boolean;
  accepts: 'any' | 'text' | { components: string[] };
}

type TypeNode =
  | { kind: 'string' }
  | { kind: 'number' }
  | { kind: 'boolean' }
  | { kind: 'null' }
  | { kind: 'literal'; value: string | number | boolean }
  | { kind: 'enum'; values: (string | number)[]; open: boolean }
  | { kind: 'array'; items: TypeNode }
  | {
      kind: 'object';
      props: Record<string, { type: TypeNode; required: boolean }>;
      closed: boolean;
    }
  | { kind: 'record'; values: TypeNode }
  | { kind: 'union'; members: TypeNode[] }
  | { kind: 'node' } // renderable, turned into a slot
  | { kind: 'ref'; name: string } // into Catalog.types
  | { kind: 'opaque'; reason: OpaqueReason; tsType: string };

type OpaqueReason = 'callback' | 'too-large' | 'generic' | 'template-literal' | 'unknown';
```

Unlike v0, nothing is silently dropped. Anything the walker can't represent becomes `opaque` with a reason and
the original TypeScript text. Curation then decides whether it's removed, kept as free-form, or replaced.

**Types come from TypeScript, not from Storybook.** Storybook's `argTypes` are produced by a docgen tool and
lose detail (the v0 spike showed react-docgen-typescript returns type names, not values). Storybook supplies
what TypeScript can't: which components are in the catalog, how they're grouped, how they're described, and
realistic example props.

## 6. Pipeline

| Stage        | Input → output                                                           | Pure | Owner                                |
| ------------ | ------------------------------------------------------------------------ | ---- | ------------------------------------ |
| acquire      | design system → TypeScript program                                       | no   | adapter                              |
| identify     | → `{ name, version, source }`                                            | no   | adapter                              |
| read stories | built Storybook → component list, categories, descriptions, example args | yes  | `storybook-source` (CLI reads files) |
| discover     | program + story list → component entry points                            | yes  | adapter                              |
| extract      | entry points → raw catalog                                               | yes  | `extract-ts`, called by the adapter  |
| normalize    | `node` props become slots, repeated types become `ref`s                  | yes  | `catalog`                            |
| enrich       | normalized + stories → categories, descriptions merged in                | yes  | `catalog`                            |
| curate       | enriched + overrides → curated catalog, plus a list of unused overrides  | yes  | `catalog`                            |
| examples     | curated + stories → example args sorted into props and slots             | yes  | `catalog`                            |
| check        | curated → story examples the catalog doesn't allow                       | yes  | `spec` (`checkExamples`)             |
| emit         | curated → files                                                          | yes  | `catalog`                            |

Storybook stories are read statically: the story files are parsed with the TypeScript compiler, never run.
Story `args` that aren't plain literals (functions, JSX, imported values) are skipped and listed in the
report. Example args are validated against the catalog too, so a story that uses a prop that no longer exists
fails the extract.

Enrich runs before curate, so a curation `description` still wins over Storybook's. Examples are added after
curate, so each arg is sorted into a prop or a slot against the final slots: curation can add slots (Mantine's
`Text` declares no `children`). Examples are checked with the spec validator, limited to
what an example sets (unknown props and slots, wrong values); what it leaves out, like JSX children that were
skipped, isn't checked. The adapter loads components in name order, because TypeScript orders union members
by when it first sees them, and the story order must not reorder allowed values in the committed catalog.

`pnpm extract` first writes Storybook's `index.json` with `storybook index`, which is much faster than a full
build, then runs the extract. `--storybook <dir>` points it at another Storybook project.

## 7. Curation

Each adapter ships a typed, declarative overrides file. For example:

```ts
export default defineCuration({
  components: { from: 'storybook', exclude: ['Portal'] }, // or an explicit list when there's no Storybook
  props: {
    dropInheritedFrom: ['BoxProps', 'MantineStyleProps', 'StylesApiProps'],
    keepInherited: ['variant'],
    dropMatching: [/^data-/, /^__/],
  },
  overrides: {
    Button: { closeEnums: ['variant', 'size'] },
    Text: { slots: { children: { accepts: 'text', multiple: true } } },
    TableTr: {
      containment: { parents: ['TableThead', 'TableTbody'], children: ['TableTh', 'TableTd'] },
    },
  },
});
```

The engine reports every override that matched nothing: a renamed prop, a removed component, a `closeEnums`
entry on a prop that's no longer an enum. Unused overrides **fail** the extract, so a design system upgrade
can't quietly break curation (scenario 5).

## 8. Spec format and layouts

```json
{
  "specVersion": 1,
  "designSystem": { "name": "mantine", "version": "9.9.0" },
  "name": "Login",
  "layout": "single-column",
  "regions": {
    "header": [
      {
        "id": "n1",
        "component": "Title",
        "props": { "order": 2 },
        "slots": { "children": ["Welcome back"] }
      }
    ],
    "main": [
      {
        "id": "n2",
        "component": "Card",
        "props": { "padding": "lg", "withBorder": true },
        "slots": {
          "children": [
            {
              "id": "n3",
              "component": "TextInput",
              "props": { "required": true },
              "slots": { "label": ["Email"] }
            },
            {
              "id": "n4",
              "component": "Button",
              "props": { "variant": "filled", "fullWidth": true },
              "slots": { "children": ["Continue"] }
            }
          ]
        }
      }
    ]
  }
}
```

- `props` holds plain data only. Renderable content always goes in `slots`.
- Slot and region items are strings (text) or nodes.
- `id` is required in saved screens (the builder assigns it) and optional in specs an agent passes to
  `validate_spec`.

**Layouts** are predefined, design-system-neutral page shells with named regions, rendered with CSS grid. The
layout list lives in `spec`, so the validator, builder, exports and MCP all share it.

| Layout          | Regions                     |
| --------------- | --------------------------- |
| `single-column` | `header`, `main`            |
| `sidebar`       | `header`, `sidebar`, `main` |
| `two-column`    | `header`, `left`, `right`   |

Layouts are data, so adding one is a new entry in the list, not new builder code.

**Spacing** ([ADR 30](adr/0030-spacing-in-screens.md)). Each layout also has a `gap` (between the items of a
region, and between the regions) and a `padding` (inside each region), both 12 and 16 px today. A region is a flex
column; the canvas and the live view read the numbers from the layout as CSS variables, and the TSX export writes
the same numbers, so all three match. A screen can't change them.

**The built-in `@stack`** is a component that belongs to no design system, named with the reserved `@` prefix.
It spaces what is inside it:

| Prop        | Values                               | Default   |
| ----------- | ------------------------------------ | --------- |
| `direction` | `column`, `row`                      | `column`  |
| `gap`       | `none`, `xs`, `sm`, `md`, `lg`, `xl` | `md`      |
| `align`     | `stretch`, `start`, `center`, `end`  | `stretch` |
| `wrap`      | `true`, `false` (rows only)          | `false`   |
| `justify`   | `start`, `center`, `end`, `between`  | `start`   |
| `grow`      | `true`, `false` (children share it)  | `false`   |

The gaps are 0, 4, 8, 16, 24 and 32 px in every design system. It has one `children` slot that holds anything the
component around it holds. Its definition is data in `spec` (`STACK_DEF`, a `ComponentDef`), read by the validator,
builder, exports and MCP. `justify` places children along the main axis; `grow` gives each child an equal share of it
(`flex: 1 1 0`, `min-width: 0` in a row, `min-height: 0` in a column). `specVersion` stays 1.

## 9. Validation

The validator walks the spec against the curated catalog and returns **every** issue, not just the first:

```ts
interface SpecIssue {
  path: string; // "regions.main[0].slots.children[1].props.variant"
  nodeId?: string; // so the builder can highlight the node
  code:
    | 'catalog_mismatch'
    | 'unknown_layout'
    | 'unknown_region'
    | 'duplicate_id'
    | 'unknown_component'
    | 'unknown_prop'
    | 'invalid_value'
    | 'missing_required_prop'
    | 'unknown_slot'
    | 'slot_not_multiple'
    | 'text_not_allowed'
    | 'invalid_child'
    | 'invalid_parent';
  message: string; // one sentence, readable by a person or an agent
  got?: unknown;
  allowed?: unknown[];
  suggestion?: string; // "did you mean \"filled\"?" (edit distance on names and enum values)
}
```

Names starting with `@` are built in: the validator knows `@stack` without a catalog entry and checks its props like
any component's, and an unknown `@` name is an `unknown_component` issue that lists the built-ins. A stack is
transparent to containment: its children are checked against the nearest parent that isn't a stack
(`WalkContext.placement` in the validator, `placementAt` in the builder), and the stack itself is checked as a child
of that parent, so it is refused where a slot lists the components it takes (a table body).

The builder runs it on every edit and shows issues on the nodes. Screens with issues can still be saved, as
drafts, and `get_screen` returns their issues alongside them.

JSON Schema is still emitted, for other tools: `toJsonSchema(catalog)` in `spec` (draft 2020-12), next to the
other exports because it describes the spec format, not only the catalog. A **differential test** runs the
same fixture specs through the validator and through Ajv on the emitted schema. They must accept and reject the
same ones, except for containment rules (allowed parents, a parent's allowed children) and duplicate ids, which
JSON Schema doesn't express; a test pins those two gaps. The schema includes the built-in `@stack`. Each node is checked only against its own component's
schema, picked by its `component` name with `if`/`then`, so checking stays fast on deep trees (a plain `anyOf`
of every component took seconds with Ajv's `allErrors`).

## 10. Builder

A Vite + React app. Its own interface uses Mantine; the canvas renders through the component map.

```
┌───────────────┬─────────────────────────────────────┬───────────────────┐
│ Components    │ Canvas  (layout: sidebar ▾)          │ Props: Button     │
│ ▸ Inputs      │ ┌────────┬────────────────────────┐ │ variant [filled▾] │
│   Button  [+] │ │sidebar │ main                   │ │ size    [md   ▾]  │
│   TextInput   │ │        │  ┌ Card ─────────────┐ │ │ disabled [ ]      │
│ ▸ Layout      │ │        │  │ [Button] selected  │ │ │ children "Save"   │
│   Card        │ │        │  └───────────────────┘ │ │ onClick  — code   │
│               │ └────────┴────────────────────────┘ │ ⚠ 0 issues        │
├───────────────┴─────────────────────────────────────┴───────────────────┤
│ Screen: login   [Save] [Open ▾]   Export: [Markdown] [TSX] [JSON]  View ↗ │
└───────────────────────────────────────────────────────────────────────────┘
```

**Editor state is the spec.** State is `{ spec, selection, past, future }`, where the selection is a node,
a region (for click-to-add) or nothing. Every change is a command
(`addNode`, `removeNode`, `moveNode`, `shiftNode`, `setProp`, `setSlotText`, `setLayout`, `setName`, `batch`) implemented as a pure function
in `spec` (`(spec, command) → spec`). `batch` applies a list of commands as one change, so one undo reverts
them all (adding a table cell that widens its row also adds a header cell this way). That gives undo and redo for free, makes edits testable without a
browser, and lets the CLI and future MCP writes reuse the same operations.

**Zustand wraps the commands** ([ADR 24](adr/0024-builder-state.md)). One store per editor, created in a
Provider. Its only write action is `run(command)`. Components read slices with selectors, so typing in the
props panel redraws only the edited node. Quick edits to the same prop merge into one undo step. The commands
use small immutable helpers (`updateNode`, `insertNode`, `removeNode`, `moveNode`) that copy only the changed
path, and spec types are `readonly`.

**Built-in parts.** When a design system loads, the builder adds the built-in `@stack` to its catalog and component
map (`withBuiltinParts`), so the component list (a "Layout" group, "Add Stack"), the canvas, the props panel and
drag and drop treat it like any component. On the canvas and in the live view it is a flex `div` with the gap, align,
wrap and justify from its props, and with `grow` its wrappers take equal shares (`canvas.css`); the name tab and panel call it "Stack".

**One catalog per screen** ([ADR 27](adr/0027-several-design-systems.md)). The builder finds catalogs with a lazy
`import.meta.glob` over `catalogs/*/catalog.json` and component maps in a registry of lazy loaders by design system
name. A screen's `designSystem` picks the pair, loaded through TanStack Query and shared through context
(`useDesignSystem()`); the editor is keyed by `name@version`, so a screen of another design system gets a fresh
store. A screen whose catalog or map is missing shows a message instead of the canvas while the toolbar keeps
working; one pinned to an older version than the installed one opens with a note. _New_ asks which design system
when there is more than one.

**Server data goes through TanStack Query.** Saved screens (the list, a screen to open or view, saving) come
from the dev API through TanStack Query: loading and error states, refetching, and no out-of-order results.
The edited screen itself stays in the Zustand store; only commands change it.

**The props panel is generated.** A dispatch table maps each `TypeNode` kind to a control:

| Type                      | Control                                                             |
| ------------------------- | ------------------------------------------------------------------- |
| closed `enum`             | Select, or a segmented control for 4 values or fewer                |
| open `enum`               | Autocomplete: suggested values plus free text                       |
| `boolean`                 | Switch                                                              |
| `array` of strings        | Textarea, one option per line (JSON if the value holds other items) |
| other `array`, `object`   | JSON editor                                                         |
| `string`, `number`        | Text input, number input                                            |
| `literal`                 | Read-only value                                                     |
| text slot                 | Text input                                                          |
| component slot            | Drop zone on the canvas                                             |
| `opaque` (callbacks, ...) | Not editable, with the reason ("callback: set in code")             |

A newly added component starts from its first Storybook example, plus the component map's `starter` content.

**Adding and moving.** v1 starts with click-to-add (adds to the selected slot or region) and move up/down
buttons. The component list dims components that don't fit where a click would add them, with the reason
(`TableTr must be placed directly inside TableThead or TableTbody.`); the check is the validator's own
(`placementProblems`). With a node selected, a click tries inside it first, then right after it, so with a
table cell selected, a cell goes after it and a badge inside it.

**Drag and drop** ([ADR 25](adr/0025-drag-and-drop-with-dnd-kit-core.md)) is a second way to choose the same
commands, so it changes input, not logic. A component dragged from the list runs the add a click would
(`addCommandAt`, header cell included) and is selected; a node dragged on the canvas runs `moveNode`. Either
is one undo step.

- _Sensors._ The pointer starts a drag after 4px, so a plain click still selects. A press anywhere on a node
  drags it, and so does a press on a component in the list. The keyboard sensor starts from the move handle on
  a selected node's tab (Space to lift, arrows to move, Space to drop, Escape to cancel), because the node
  itself holds real inputs where Space must stay typing. In the list, the Add button stays the keyboard way,
  and the move up/down buttons stay too.
- _Targets._ `editor/drop-target.ts` is pure: from the spec, the catalog, the pointer and the measured boxes
  of the nodes and regions, it returns the container and index. The deepest component slot under the pointer
  is tried first, then the slots around it, then the region; the first that allows the component wins, so a
  table row dropped on a cell lands in the body. Inside a container the index comes from the pointer against
  each child's midpoint along the flow (a column or a row, told from the children's boxes). An empty
  container gets index 0. A node can't go into itself or its own descendants.
- _Rules._ Whether a component fits is `placementProblems`, the validator's own check. If no container
  under the pointer allows it, the drop zone shows the reason in red, the cursor says not allowed, and
  dropping does nothing. Dropping a node where it already is also does nothing.
- _Feedback._ A line shows the insertion point, an empty container is outlined, and a `DragOverlay` shows the
  component's name, with a sample when it comes from the list. Moves and drops are announced through dnd-kit's
  live region in plain words ("Moved Button into Card n2, position 2.").
- _Table parts_ (bare nodes) are draggable by pointer through the same hook, spread onto the table element,
  and are valid targets. They have no wrapper to hold a handle, so the keyboard way for them is the move
  buttons.
- The canvas knows nothing of dnd-kit: the editor passes a `useNodeDrag` hook in `CanvasEditing`, so the
  read-only live view has no drag code on its path.

**Isolation.** Each canvas node renders inside an error boundary. A component that throws on bad props shows
an inline error instead of blanking the canvas. Each panel (toolbar, component list, canvas, props panel,
issues) and the app as a whole have their own error boundary too, so one failing panel leaves the rest
usable. Since v2 the canvas renders in a same-origin iframe through a React portal
([ADR 28](adr/0028-canvas-in-an-iframe.md)): one React tree and one store, but the design system's CSS loads
only in the frame, its portals (dropdowns) open there, and media queries follow the frame's width. A width
switch above the canvas sets the frame to fit, phone (375px), tablet (768px) or desktop (1280px), scaled down
when wider than the well; the choice is a view setting kept in `localStorage`, not part of the spec. Drags
cross the frame through pure offset and scale maths (`editor/frame-geometry.ts`), and the editor's shortcuts
listen in both documents.

**Live view.** `/view/<screen>` renders a saved screen alone, read-only, with real components. It's the
"render the JSON directly" option, useful for sharing and review.

**Design systems (v3, ADR 34).** `/design-systems` lists them (name, source, components, status; the built-in
ones read-only, unlisted ones hidden) and has an "Add design system" button; `/design-systems/new` is the
six-step wizard, and `/design-systems/<name>` edits one and shows the upgrade diff. The toolbar's "Design
systems" icon button and the picker's "Add design system…" item lead here.

## 11. Screen storage

Screens are files: `screens/<name>.screen.json`. The builder's Vite dev server gets a small middleware:

| Route                    | Action                                                  |
| ------------------------ | ------------------------------------------------------- |
| `GET /api/screens`       | list names, titles, design system, issue count          |
| `GET /api/screens/:name` | load                                                    |
| `PUT /api/screens/:name` | validate, then save (issues are returned, not blocking) |

`GET` returns each screen's `version` (see §13) and `PUT` returns the new one. A `PUT` can carry `If-Match: <version>`
(replace only if the file still has it) or `If-None-Match: *` (create only); when the check fails the answer is `409`
with code `conflict`. The builder sends the version it loaded, or `If-None-Match: *` for a screen it has never saved,
so a save never overwrites a change made elsewhere (ADR 32). The answer is `503` with code `busy` when another
program held the screen for too long.

Design systems have their own routes, handled by `apps/builder/server/design-systems-api.ts` and typed in
`apps/builder/src/design-systems-api.ts` (ADR 34 decision 5):

| Route                                  | Action                                                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `GET /api/design-systems`              | the list: built-in adapters (from `catalogs/`) and found folders, with catalog and installed versions         |
| `POST /api/design-systems/link`        | checks a library folder and returns its package, exports and catalog version; writes nothing                  |
| `POST /api/design-systems/inspect`     | reads the library's exports, props, providers and CSS files with TypeScript; writes nothing                   |
| `POST /api/design-systems/draft`       | builds the draft catalog, the curation report and the open decisions in a temporary folder                    |
| `POST /api/design-systems/check`       | runs the check kit against the draft (all stages but `render`)                                                |
| `PUT /api/design-systems/<name>`       | writes `design-systems/<name>/` and the catalog, runs `pnpm install` for it, checks it                        |
| `GET /api/design-systems/<name>`       | the saved file and its versions, for the edit page                                                            |
| `POST /api/design-systems/<name>/diff` | the upgrade report (catalog changes and the saved screens they break) for a fresh extraction, writing nothing |

Nothing is written before `PUT`: `link`, `inspect`, `draft` and `check` read the library folder (TypeScript runs
on it where it is) and work in a temporary folder that is deleted afterwards. Every request that is not a `GET`,
including `PUT /api/screens/:name`, must be `Content-Type: application/json` with an `Origin` equal to the dev
server's own host; otherwise the answer is `403` `{ code: 'forbidden', message }` (ADR 34 decision 8).

`screens-store` does the file work for both the middleware and the MCP server. Names must match
`^[a-z0-9][a-z0-9-]{0,63}$`, so paths can't escape the folder. Files are written with stable key order and
2-space indent, so git diffs stay readable, and atomically (a temporary file in the folder, then a rename). A lock file per screen
keeps the builder and the MCP server from saving the same screen at once (ADR 32). The builder never runs as a public server: there's no auth in v1.

The folder is `screens/` unless the `SCREENS_DIR` environment variable names another one (the Playwright
smoke test uses a temporary folder, so it never writes to `screens/`).

## 12. Exports

All exports are pure functions in `spec`, available from the builder, the CLI and MCP.

| Format      | What it is                                                                                                      | For                              |
| ----------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| JSON        | The spec itself                                                                                                 | Tools, storage                   |
| Markdown    | Layout and regions as headings, the component tree as a nested list with props, issues at the end               | People reviewing, agents reading |
| TSX         | A React component using the real imports from the component map. Layout regions become a plain CSS grid wrapper | A starting file a developer owns |
| JSON Schema | One schema for specs, with a definition per component, from the catalog                                         | Other tools                      |

Where each is available: the builder's Export menu (Markdown, TSX, JSON), the CLI (`pnpm cli export`,
`validate` and `schema`) and the MCP `get_screen` formats (JSON, Markdown, TSX). TSX imports come from the
component map in the builder and from the catalog (`catalogImports`) in the CLI and MCP; a test checks that
the two give the same file.

In TSX, the layout is a CSS grid with the layout's gap and each region is a flex column with the layout's gap and
padding, as on the canvas. Components that flow inline (buttons) directly in a region are written with
`alignSelf: 'flex-start'`, like the canvas shows them, from the component map's `inline` or the catalog's. A `@stack`
is written by the design system's `stack` emitter (Mantine `Stack` or `Group`, shadcn/ui a Tailwind `div`), as the
component the catalog's `stack` describes, or, without either, as a `div` with an inline flex style. The CLI uses the
Mantine and shadcn/ui emitters; the MCP server may not depend on an adapter, so for those two it writes the `div`. Markdown
says once that regions stack their items with the layout's gap and padding, and describes each stack in words
("a vertical stack, 16px gap", "a horizontal stack, 16px gap, children share the space, spread to the edges").

The TSX export is deterministic: the same spec always gives the same file. It doesn't connect data, events or
routing. That's the job of the developer or the agent, which is why MCP exists alongside it. Every saved screen
in `screens/` has a golden TSX file in `apps/builder/src/__golden__/tsx/`, inside the builder's TypeScript
project, so the builder's typecheck compiles each export against Mantine. The export does its own formatting
(100 columns, JSX attributes in the spec's order) instead of running a formatter, so `spec` stays free of
tooling.

## 13. MCP server

stdio transport: `screen-builder-mcp --catalogs catalogs --screens screens/`. `--catalogs` serves every catalog in the folder;
`--catalog <folder>` (one catalog) still works and serves only that one.

| Tool                | Input                                              | Output                                                                                                      |
| ------------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `list_screens`      | none                                               | name, title, layout, design system and issue count for every saved screen (checked against its own catalog) |
| `get_screen`        | `{ name, format?: 'json' \| 'markdown' \| 'tsx' }` | the screen in that format (default JSON), plus its current issues                                           |
| `list_components`   | `{ designSystem? }`                                | name, category, one-line description and slot names (short, to save context)                                |
| `get_component`     | `{ name, designSystem? }`                          | import and JSX element; props with types, allowed values and defaults; slots; containment; examples         |
| `validate_spec`     | `{ spec }`                                         | `{ valid, issues: SpecIssue[] }`, checked against the catalog the spec names                                |
| `save_screen`       | `{ name, spec, version?, draft? }`                 | `{ version, issues }`. Only with `--allow-writes`. Creates a screen, or replaces one whole                  |
| `edit_screen`       | `{ name, version, commands, draft? }`              | `{ version, issues, createdIds? }`. Only with `--allow-writes`. Changes part of a screen with edit commands |
| `preview_screen`    | `{ name }`                                         | The Markdown outline as text, and `{ name, spec, version }` as `structuredContent`. Only with `--preview`   |
| `screenshot_screen` | `{ name, width? }`                                 | A PNG image of the saved screen. Only with `--browser`                                                      |
| `compare_screen`    | `{ name, url, width? }`                            | Pass or fail, share, regions, and the side-by-side image. Only with `--browser`                             |

The intended agent flow, stated in the tool descriptions: `list_screens` → `get_screen` → `get_component` for
anything unfamiliar → write the code → `validate_spec` on anything changed. `designSystem` is a name (its newest loaded version) or `name@version`; it can be left out only when one design system is
loaded, and otherwise the error lists the choices. A spec whose catalog isn't loaded gets one `designSystem` issue, not an
error. Contract tests run the server with an in-memory MCP client against fixture screens.

**Preview (ADR 33).** With `--preview <file>` the server also serves that file as the MCP App resource
`ui://screen-builder/preview.html` (MIME type `text/html;profile=mcp-app`) and offers the read-only tool
`preview_screen`, whose `_meta.ui.resourceUri` names it. A host that supports MCP Apps (Claude Desktop, claude.ai)
loads the file into a sandboxed iframe and hands it the tool result; other hosts, Claude Code included, show the
text. The file is `apps/builder/dist-preview/preview.html`, built by `pnpm build:preview`: the builder's second Vite
entry (`preview.html`, `src/preview/`) as one file by `vite-plugin-singlefile`, with both design systems, their CSS
and every catalog inlined, so it needs no network (no `_meta.ui.csp`). It renders the spec with the same
`ScreenView` as `/view/<name>`, reports its height through the `ext-apps` `App`'s auto-resize, and uses the host's
theme only for the page around the screen. The server reads the file once at start-up and exits with a message on
stderr if it can't; without the flag `tools/list` and `resources` are unchanged. The server imports no builder or
adapter code, only `@modelcontextprotocol/ext-apps` (pinned to 1.7.5, which works with SDK 1.x).

**Visual check (ADR 35).** `--browser` (it needs `--preview`; without it the server exits with a config error)
adds two read-only tools: `screenshot_screen { name, width? }` returns a PNG `image` part of the saved screen and a
text line, and `compare_screen { name, url, width? }` takes the same picture and one of a running app's page (`url` is
`http` or `https` only), compares them and returns the verdict as text, `structuredContent` `{ pass, share, threshold,
width, regions }` and the side-by-side image with the regions outlined. `width` is 375, 768 or 1280 (default). Pictures
come from headless Chromium through `packages/screenshot`, started on the first call and closed when the server
exits; an unreachable URL, missing Chromium or a preview that can't render the screen answers `isError` with the
message. The server receives the browser as a dependency (`BrowserTools`), so contract tests use a fake that returns
fixture PNGs. The instructions then say to call `compare_screen` after implementing and fix the outlined regions.

**Writing (ADR 32).** The server is read-only unless started with `--allow-writes`; without it `save_screen` and
`edit_screen` aren't listed, so `tools/list` shows the five tools above and the instructions describe no write flow.
With it, the instructions add the flow `get_screen` → `edit_screen` (or `save_screen` for a new screen) → fix the
issues it returns.

- **Versions.** `list_screens` and `get_screen` return each screen's `version`: the first 16 hex characters of the
  SHA-256 of the file's bytes (the memory store hashes the text it would write, so tests see the same kind of stamp).
  `edit_screen` always needs the version it read. `save_screen` without a `version` only creates and is refused when
  the screen exists; with one it replaces the screen. If the file changed since, the write is refused with a `conflict`
  error that carries the current version and tells the agent to call `get_screen` again. The check and the write are
  one step, also when the builder saves at the same moment: a save holds `<name>.screen.json.lock` for both, and
  answers `busy` when another process keeps the lock for more than 5 seconds.
- **Edit commands.** `commands` is the `spec` package's `Command` list (`addNode`, `removeNode`, `shiftNode`,
  `moveNode`, `setProp`, `setSlotText`, `addSlotText`, `setSlotItemText`, `removeSlotItem`, `batch`, `setLayout`,
  `setName`), parsed with a Zod schema in `mcp-server` (`spec` has no Zod dependency) and applied in order as one
  change. Unlike the builder's forgiving `applyCommand`, the server uses `applyCommandChecked`: a command that can't
  apply (unknown node id, region or layout; a slot the component lacks, checked against the catalog; an index out of
  range; a node moved into itself; an id already in use) stops the edit, the error names its index and type
  (`command_failed`, `step`), and nothing is written. In `addNode`, node ids (nested children too) may be left out; the
  server fills `n<number>` above the highest in use, and `createdIds` lists them in order.
- **Issues and drafts.** After the change the spec is validated against the catalog it names. With issues and without
  `draft: true`, nothing is written and the error (`has_issues`) returns them. With `draft: true` the screen is saved
  and the issues come back in the result. Input that isn't a spec at all (`invalid_shape`) is always refused.

`list_components` and `get_component` also describe the built-in `@stack` for every design system, and the server's
instructions mention it in one line. `get_screen` as Markdown describes each stack in words, and as TSX writes it as a `div`
with an inline flex style (no component map to ask).

`get_screen` returns JSON, Markdown or TSX. The server has no component map (it may not depend on an adapter), so its TSX imports come from the catalog: the npm source plus each component's symbol, `Table.Tr` being `Table` with member `Tr`. A test in the Mantine adapter checks that this matches the component map. `get_component` flattens each prop
for agents: the type as text, the allowed values of a closed list, the default, and `setInCode` for callbacks
and other props a screen can't hold. It also gives the import line, from the catalog's npm source.

## 14. Storybook

`apps/storybook` holds stories for the catalog's Mantine components. It stands in for "our design system is
documented in Storybook" from the brief. Titles give categories (`Inputs/Button`), story names and `args` give
examples, and component docs give descriptions.

`storybook-source` reads the build output's index and the story files listed in it. It doesn't depend on
Mantine or on Storybook's runtime.

Confirmed at the start of M2, with Storybook 11.0.3 (`@storybook/react-vite`):

- **Index.** `storybook build` writes `storybook-static/index.json`: `{ v: 5, entries }`. Each entry has `id`,
  `title`, `name`, `importPath` (the story file), `type` (`story` or `docs`), `tags` and, for stories,
  `exportName`. `componentPath` points at the module the component is imported from (`@mantine/core`'s
  entry), not at the component, so the component's name comes from the story file's `component` field.
- **Story files.** CSF 3: a default export `meta` object with `title`, `component`, optional `args` and
  `parameters.docs.description.component`, and one named export per story with `args`. Storybook 11
  recommends CSF 4 factories (`preview.meta()`, `meta.story()`) but keeps CSF 3; v1 reads CSF 3, the format
  most existing Storybooks use.
- **Manifests.** Storybook 11 also writes `manifests/components.json` with component names and snippets. Its
  docs say the schema is not a public API, so `storybook-source` doesn't read it.

## 15. Testing

| Layer              | Approach                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `extract-ts`       | One tiny fixture file per TypeScript construct (open union, closed union, generic with default, callback, `ReactNode`, template literal, intersection, nested object, inherited interface), each with a golden IR file                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `storybook-source` | Fixture story files and index: categories, examples, skipped non-literal args                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Adapter            | Golden snapshot of real output (e.g. Mantine `Button`) to catch upstream changes. Updating a snapshot is a reviewed change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `catalog`          | Golden tests for enrichment, normalization, curation (including unused-override errors) and each emitter                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `spec`             | Table-driven validator tests. Command tests (`spec + command → spec`). Golden Markdown and TSX exports; exported TSX compiles. Differential test against Ajv                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `screens-store`    | Round trip, name rules, stable formatting                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `mcp-server`       | Contract tests through an in-memory client                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `apps/builder`     | Vitest + Testing Library: props panel generates the right controls; add, edit, save, reload gives the same spec. The integration tests run the real app in jsdom, with `fetch` routed to the dev API handler over an in-memory store (no mock server). One Playwright smoke test of the full flow (`pnpm e2e`, `apps/builder/e2e/smoke.spec.ts`): it starts its own dev server on port 5181 with a temporary screens folder, then adds, edits and drags components with real mouse events, undoes and redoes, saves, reopens after a reload, checks the live view, downloads the TSX export and fails on any console error. It is not part of `pnpm check` because it needs a browser |

Golden files sit in `__golden__/` next to their test and are written with Vitest's `toMatchFileSnapshot`.
Update them with `pnpm vitest run <package> -u` and review the diff. They are written with `goldenStringify`
(`catalog`), which sorts object keys and enum values: TypeScript orders union members by load order, so
adding an unrelated component can reorder them. To see TypeScript's own order, drop the sort in
`goldenStringify`.

Tools: Vitest, Biome, `tsc --noEmit` per package. CI (GitHub Actions) once the repository is on GitHub.

## 16. Design patterns

| Pattern                                 | Where                                               | Why                                                                                                     |
| --------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Adapter                                 | `DesignSystemAdapter` per design system             | One interface for very different sources                                                                |
| Pipeline of pure stages                 | enrich → normalize → curate → emit                  | Each stage can be tested from fixtures alone. No hidden state                                           |
| Recursive descent with a dispatch table | `extract-ts` type walker; props panel control table | One small function per type kind instead of long `if` chains. Unknown kinds go to one place (`opaque`)  |
| Intermediate representation + emitters  | `catalog`, exports                                  | One type algebra and many outputs (schema, docs, controls, Markdown, TSX). Nothing re-parses TypeScript |
| Command + immutable state               | builder edits                                       | Undo/redo for free, edits testable without a browser, shared with the CLI and later MCP writes          |
| Declarative configuration               | curation files, layouts, component maps             | Decisions become reviewable data, and unused overrides are detected                                     |
| Errors as values                        | validator, curation                                 | `SpecIssue[]` and `CurationReport` instead of exceptions. Every problem at once                         |
| Registry                                | adapters, component maps, layouts                   | Adding a design system or layout means registering, not editing a `switch`                              |
| Repository                              | `screens-store`                                     | One place for file access, shared by the builder API and MCP                                            |
| Visitor                                 | spec walker                                         | One traversal with path tracking, shared by the validator, exports and edit helpers                     |
| Structural sharing                      | spec edit helpers                                   | Unchanged nodes keep their identity, so undo is cheap and React skips redrawing them                    |
| Store + selectors                       | builder (Zustand)                                   | Fine-grained redraws; commands callable from shortcuts and drag-and-drop                                |
| Dependency injection by parameter       | `ScreensStore`, id generator                        | Tests use in-memory stores and predictable ids, with no mocking library                                 |

Code-level conventions (errors, input checks, ids, naming) are in
[ADR 23](adr/0023-code-patterns.md):

- Plain functions and data, no classes except errors.
- Expected problems are returned as values (`SpecIssue[]`, `Result`); bugs throw.
- Zod checks MCP tool arguments, HTTP bodies and config files; specs use our own validator.
- Nodes are found by id in commands and by path in issues; ids are per-screen counters (`n1`).
- Handler tables are typed `Record<Kind, Handler>`, so a missing kind fails to compile.

```ts
/** What the CLI needs from a design system adapter (packages/catalog/src/source.ts). */
interface DesignSystemSource {
  identify(): DesignSystemId;
  /** Reads the given components with every prop, nothing dropped. */
  extract(components: readonly string[]): ComponentDef[];
  readonly curation: Curation;
}
```

Storybook discovery (M2) and async sources such as the shadcn registry (v2) extend this interface when
they arrive.

## 17. Milestones

|                         | Scope                                                                                                                                                                                                                                                                  | Done when                                                                                   |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **M0**                  | Workspace skeleton: pnpm, TypeScript 6, Vitest, Biome, package boundaries. The v0 spike moves to `spike/v0/` and is deleted once M1 covers what it found                                                                                                               | `pnpm test` and `pnpm lint` run on empty packages                                           |
| **M1** vertical slice   | Mantine `Card`, `Title`, `Button` through every layer: extract, curate, catalog, validator, `single-column` layout, builder with click-to-add and generated props panel, save to `screens/`, MCP `list_screens` + `get_screen` + `get_component` + `validate_spec`     | You build a login screen in the builder, save it, and Claude Code implements it through MCP |
| **M2** catalog (done)   | 10 components plus compounds (`Table.*`, `Card.Section`) and containment. `apps/storybook` and `storybook-source`: categories, descriptions, examples. All 3 layouts                                                                                                   | Golden tests, clean curation report, the builder's component list comes from Storybook      |
| **M3** builder (done)   | Drag and drop (dnd-kit), undo/redo, issues shown on nodes, live view page, Markdown + TSX + JSON Schema exports, Playwright smoke test                                                                                                                                 | Exported TSX compiles; the full flow passes the smoke test                                  |
| **M4** handoff and docs | `agent-docs` CLI command (writes a marked block into a project's `AGENTS.md` or `CLAUDE.md` with the MCP setup and agent flow), `diff` demo for scenario 5, README with architecture diagram and demo GIF, recorded Claude Code session implementing two saved screens | README published with the demo                                                              |
| **v2** (done)           | shadcn/ui adapter (pluggability proof), accuracy harness, iframe canvas, MCP App preview, `save_screen` over MCP                                                                                                                                                       |                                                                                             |
| **v3** (done)           | Teams add their own design system through a wizard in the builder (ADR 34), proven with MUI; a visual check of built screens in the CLI, the builder and MCP (ADR 35). Milestones M5 to M8 below                                                                       | A MUI screen added only through the wizard, built by an agent, passes the visual check      |

The four gaps found in M2 are done: string-array props have a list control, table parts get their tab and
issue marker from an overlay, a body cell that widens its row adds a header cell (header cells are not
removed with body cells), and `inline` can depend on props so a full-width Button fills the row.

`agent-docs` and `diff` are done in M4 (ADR 26). `diff` is the scenario 5 demo: `packages/cli/fixtures/upgrade/`
holds two tiny catalogs and two screens, one of which an upgrade breaks. The README architecture diagram (Mermaid, consistent with §4) is done, and
so is the demo GIF at the top of the README (`docs/demo.gif`, recorded with the scripts in `apps/builder/demo-video/`).
The recorded Claude Code session is in [agent-session.md](agent-session.md).

Drag and drop (§10) is done in M3: from the list, moving nodes, table parts, keyboard and announcements.

### v3

v3 answers two questions a user asks before trusting the tool: "can my team use it with our own component
library?" ([ADR 34](adr/0034-adding-a-design-system-through-a-wizard.md)) and "did the agent's screen come
out looking right?" ([ADR 35](adr/0035-visual-check-of-built-screens.md)). M5 to M7 build on each other;
M8 depends on none of them and can run alongside. The MUI proof in M7 uses M8 to check its screens.

| Milestone                               | Steps                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Done when                                                                                                                                                                               |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **M5** design system as data (done)     | 1. Types for `design-system.json` in `catalog`: per-component imports (`ImportRef` plus `kind`), glob `dropMatching`. 2. `packages/adapter-generic`: Zod schema, generated `props.ts` and `components.ts` (explicit imports, "do not edit" header), the source, component map and stack emitter built from the JSON, optional `adapter.ts` and `frame.tsx`. 3. `design-systems/*` in the workspace; the CLI and the builder find them; the boundaries test allows them. 4. The shared check kit with structured results (stage, component, fix), used by Mantine and shadcn/ui too. 5. A three-component fixture library, linked as a folder source and described only by JSON, with a subpath and a default export                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | The fixture library is extracted by the CLI, is served over MCP and passes the check kit, with no registration edited by hand                                                           |
| **M6** the wizard, folder source (done) | 1. The folder source: Dev API routes `link`, `inspect`, `draft`, `check`, `GET` and `PUT /<name>` and `diff`, and the design-systems list, with the origin and content-type check on every route that writes (screen saves too) and name validation; `server.fs.allow` from the linked folders; the folder's version hash. 2. Pure suggestion logic: allowed values from type unions and Storybook args, parts from names and static members, provider candidates, the count of open decisions. 3. The "Design systems" toolbar button and the list page `/design-systems` (built-in ones read-only), and the six steps (find, theme, components, props, spacing, check) at `/design-systems/new`, with the four component states and the `frame.tsx` template; reached from the list, the design-system picker and the New screen dialog. 4. Edit and refresh at `/design-systems/<name>`, showing the `diff` report before a new catalog is written. 5. `create-adapter` in the CLI. 6. A Playwright test that adds the fixture library from its folder; a dev API test that a cross-origin write is refused                                                                                                                                                    | The e2e test goes from step 1 to a saved screen in the fixture library without editing a file                                                                                           |
| **M7** npm source, MUI proof (done)     | 1. The npm source: routes `versions`, `install` and `cancel`, release-age filtering, blocked install scripts, token-free `pnpm` output (with a test), and the upgrade flow. 2. `@mui/material` 9.6.0 installed from the wizard, with the optional Emotion packages ticked there. 3. Button, TextField, Card (with CardHeader, CardContent and CardActions as parts), Typography, Chip and Alert, with Stack as the spacing component, through the wizard (`MUI_E2E=1 pnpm e2e mui`); the only hand edit is `CssBaseline` in the wizard-started `frame.tsx`; gaps fixed in the wizard, the preview, the format and the canvas (ADR 34, revision of 2026-12-22). 4. The `mui-login` and `mui-settings` screens, saved in the editor, hand-built pages in `apps/demo` that pass the visual check, and a MUI harness template checked with `--fake-agent`; the harness run with real agents (12 runs, 2026-12-22) scores 100 on every code score with MCP and passes the visual check in 6 of 6 runs, with agents that started from `get_screen`'s TSX; the baseline scores 86, 66, 80 and 67 and passes in 2 of 6 (ADR 35, correction of 2026-12-22). 5. `docs/adding-a-design-system.md`, the guide, with pictures of the wizard's screens and the adapter contract | MUI is added with no hand edits, its scores are in the harness report, its screens pass the visual check, and the guide is in the repo                                                  |
| **M8** visual check (done)              | 1. `packages/screenshot`: the pure comparison (pixel share, regions, diff and side-by-side images) tested on fixture PNGs, and Playwright capture of the preview file and of a URL. 2. `screenshot` and `compare` in the CLI. 3. A Compare panel on the live view page. 4. `screenshot_screen` and `compare_screen` behind `--browser`, with contract tests; `agent-docs` mentions the flag. 5. A visual score in the harness, per run and through `pnpm harness visual` on saved runs, with a column in the report; the share is measured against the content area, and the 1% threshold was tuned on the saved example runs and kept (ADR 35, revision of 2026-12-17)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `apps/demo`'s login passes against the saved login at 375, 768 and 1280 px, and a deliberately broken copy fails with the changed region outlined                                       |
| **M9** realistic fixture (done)         | 1. `fixtures/acme-design-system`: `Button`, `TextField`, `Card` with three parts, `Badge`, `Alert`, a `ThemeProvider` with tokens as CSS variables, one stylesheet, `clsx`; built to `dist/` with `.d.ts` and an `exports` map. 2. Add it through the wizard from its folder; fix each gap with a fixture. 3. Two acme screens and a hand-built acme page                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Both acme screens are saved through the wizard and pass the visual check at 375, 768 and 1280 px ([ADR 36](adr/0036-private-sources-git-and-registry.md))                               |
| **M10** private registry (done)         | 1. A Verdaccio test helper (in-process, on 127.0.0.1, `@acme/*` needs a login, no uplinks). 2. Publish acme 1.0.0, 1.1.0 and a too-new 1.2.0; with the real pnpm and a valid token the npm source lists, installs, saves, cancels and upgrades. 3. No token, a wrong token and a revoked user give the `npm login` command and leave nothing behind, also when access is lost between two steps. 4. A test that the token appears in no answer, log, file or lockfile; pnpm's printed start of a token is removed (ADR 36, revision of 2026-12-22)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | The registry tests pass, and the acme screens pass the visual check when installed from the registry (0.00% at 375, 768 and 1280 px, `pnpm e2e acme-npm`)                               |
| **M11** git source (done)               | 1. The `git` source kind: tags from `git ls-remote`, a shallow clone at a tag into `.screen-builder/sources/`, pinned to the commit, refresh through the upgrade flow. 2. Git runs with the user's credentials and `GIT_TERMINAL_PROMPT=0`; URLs with credentials are refused. 3. A local git server (`git http-backend` with basic auth) in tests: no credentials, refused, not found, unknown tag, network down, access revoked between adding and refreshing. 4. A checklist for a real private GitHub repository                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | The git tests pass, the GitHub checklist is done once by hand (over SSH on 2026-12-22; an HTTPS token is still untried), and the acme screens pass the visual check from the git source |

**Not in v3** (candidates for later): more components and responsive props, a bigger agent measurement
(Opus, Haiku, an `edit_screen` task), a hosted demo and team sharing (§18 question 5), an installable
`npx screen-builder` (needs a build step and npm publishing), moving the Mantine and shadcn/ui adapters to
the data format, private Storybook integration, frameworks other than React, and the small items left from v2: dark mode, re-recording the demo GIF, typed node ids.

## 18. Risks and open questions

**Risks**

- **Mantine has its own docs MCP server** (`@mantine/mcp-server`: `search_docs`, `get_item_props`, ...).
  It overlaps with `get_component` for Mantine. Ours differs in what it's for: saved screens, validation
  against a curated catalog, and any design system, including a company's own that has no MCP server.
  The README says so, and the two can run side by side.

- **TypeScript 7.** The native compiler has a different API. v1 pins TypeScript 6. If 6 stops working with
  new design system types, the walker needs porting.
- **Storybook's formats change.** The static index and story file format move between majors. The version is
  pinned and `storybook-source` is isolated behind fixtures, so a change touches one package.
- **Rendering arbitrary props.** Some prop combinations throw at runtime. Error boundaries per node contain it,
  and closed enums from curation reduce it.
- **The canvas and the TSX export drift apart.** Both read the same spec and component map, and the TSX
  fixtures are compiled in tests. A visual comparison is planned for v3 (ADR 35).
- **Scope.** v1 is a builder and a pipeline. The vertical slice in M1 is the guard: if M1 is slow, M3 polish is
  cut before anything in the brief.

**Open questions, with the default I'll use unless you say otherwise**

1. Package scope and names: `@screen-builder/*`.
2. One MCP server serves every catalog it is given (`--catalogs`); each screen is checked against the catalog it
   names ([ADR 27](adr/0027-several-design-systems.md), §19).
3. License for this project: MIT, matching Mantine.
4. The v0 spike: moved to `spike/v0/` in M0, never published, deleted after M1.
5. Hosted demo: the builder needs its dev API to save. A public demo would be the live view pages built as a
   static site, plus the GIF. Decide in M4.
6. Storybook version and the exact files to read: confirmed from Storybook's documentation at the start of M2.

## 19. Several design systems at once (proposed)

Status: step 1 is built, from [ADR 27](adr/0027-several-design-systems.md). Step 2, the shadcn/ui adapter, is not.

v1 never names a design system in the core. The builder and the MCP server used to load exactly one
catalog; they now use every catalog in `catalogs/`, choosing one per screen from its
`designSystem` field, in two steps:

1. **Several catalogs, no new design system.** Proven with a second tiny fixture catalog in tests.
2. **The shadcn/ui adapter**, whose diff should touch only its own package and two registry lines.

| Part       | Before step 1                                            | Step 1 (built)                                                                                                                                                      |
| ---------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Builder    | Imports `mantine@9.9.0` and `mantineMap` in `catalog.ts` | Lists catalogs with a lazy `import.meta.glob`; a registry of lazy component map loaders by name; both passed to the editor through context, keyed by `name@version` |
| New screen | Always Mantine                                           | Asks which design system when there is more than one                                                                                                                |
| Dev API    | Validates every save against one fixed catalog           | Validates against the catalog the spec names; a missing catalog is an issue, not an error                                                                           |
| MCP        | `--catalog`, one per process                             | `--catalogs <folder>`, one process; `get_component` and `list_components` take an optional `designSystem`                                                           |
| CLI        | `SOURCES` has `mantine`                                  | One entry per adapter; `agent-docs` writes `--catalogs`                                                                                                             |

The open questions are in ADR 27; the main one is keeping a second design system's global CSS (Tailwind for
shadcn/ui) from restyling the builder's own Mantine panels.
