# Screen Builder

**Design screens with your team's real components, then let an AI coding agent build exactly what you designed.**

![The builder: components on the left, a "Team members" screen on the canvas, and the selected button's settings on the right](docs/images/builder.png)

Product managers and designers put screens together in the browser, from the same components developers ship.
Each screen is saved as a small file. A coding agent such as Claude Code reads that file and writes the code
with the right components, settings and spacing.

[Why](#why) · [Does it work?](#does-it-work) · [How it compares](#how-it-compares) · [Quick start](#quick-start) · [System design](#system-design) ·
[Your design system](#use-your-own-design-system) · [Limits](#limits)

## Why

Coding agents are good at writing screens and bad at guessing what you meant. Often, the only design they get is a
screenshot.

| With a screenshot                                           | With Screen Builder                                                   |
| ----------------------------------------------------------- | --------------------------------------------------------------------- |
| It shows how a button looks, not which button it is         | The agent reads the exact component and its settings                  |
| The agent can invent options that don't exist               | Every screen is checked against what your components really accept    |
| Spacing is guessed by eye                                   | Spacing is part of the design, in pixels                              |
| Mockups drift away from the real components                 | Designers use the real components                                     |
| A library upgrade can break screens without anyone noticing | One command lists what changed and which saved screens it would break |

**Who it's for:** teams that have a React component library and use coding agents.

## Does it work?

We measured it. A fresh agent gets one design and an empty app, and we compare the code it writes with the
design. Half of the runs use Screen Builder. The other half get only a screenshot.

| Score out of 100     | With Screen Builder | Screenshot only |
| -------------------- | ------------------- | --------------- |
| Right components     | **100**             | 86              |
| Right props and text | **100**             | 68              |
| No invalid props     | **100**             | 95              |
| Right spacing        | **99.9**            | 41              |

30 runs, 5 screens, Claude Sonnet 5.5, about $0.05 a run either way
([report](harness-results/2026-12-15-final/report.md)). A later test with MUI gave the same picture: the built page
matched the design in 6 of 6 runs, against 2 of 6 with a screenshot
([report](harness-results/2026-12-22-mui/report.md)).

**How to read this:** Screen Builder can hand the agent starting code, and in the main test the agents kept it
almost unchanged. So the numbers show that a design reaches the code intact. They don't show that an agent could
rebuild it from a description.

## How it compares

These tools solve neighbouring problems, and you can use them together.

| Tool                                                                      | What the agent gets                                                   | What's different here                                                          |
| ------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [Figma's MCP server](https://developers.figma.com/docs/figma-mcp-server/) | A free-form design. Code Connect can link its components to your code | The design is made of your components from the start, and checked against them |
| [Storybook's MCP server](https://storybook.js.org/docs/ai/mcp/overview)   | Your components' docs, props and examples                             | It also has the screens: which components to use, where, and how               |

The price is freedom: you can't draw something your library doesn't have. Explore new ideas in Figma. Use Screen
Builder for screens made of components that already exist.

## Quick start

You need Node 24 and pnpm 11.

**1. Open the builder**

```bash
git clone https://github.com/tahamiskini/screenspec.git
cd screenspec
pnpm install
pnpm dev
```

Go to http://localhost:5180 and open `team-members`, or start a new screen and save it. Screens are saved in `screens/`.

**2. Connect your agent.** Run this in your app's folder, with the real path to your copy of this repository:

```bash
claude mcp add screen-builder -- node /path/to/screenspec/packages/mcp-server/src/main.ts --catalogs /path/to/screenspec/catalogs --screens /path/to/screenspec/screens
```

**3. Ask for the screen**

> Implement the team-members screen from Screen Builder.

Your app needs the design system the screen uses. For `team-members`, that's Mantine.

## System design

### The big picture

Two JSON formats are the contract between every part. A **catalog** says what your components accept. A **screen** is
a tree of those components. Each part reads or writes one of the two, so the parts stay independent of each other.

```mermaid
flowchart TB
  lib["Your component library<br/>TypeScript types, Storybook"]
  rules["Your rules<br/>design-system.json"]
  catalog[("Catalog<br/>what components accept")]
  builder["Builder<br/>people design here"]
  screens[("Screens<br/>what people designed")]
  mcp["MCP server<br/>agents read here"]
  agent["Coding agent"]
  app["Your app"]

  lib -->|"extract"| catalog
  rules -->|"curate"| catalog
  catalog -->|"components and settings"| builder
  builder -->|"validate and save"| screens
  screens -->|"the design"| mcp
  catalog -->|"exact props"| mcp
  mcp -->|"tools"| agent
  agent -->|"writes code"| app
```

| Part           | Its job                                                                         | Code                                        |
| -------------- | ------------------------------------------------------------------------------- | ------------------------------------------- |
| **Extractor**  | Turns TypeScript types into the catalog                                         | `extract-ts`, `storybook-source`, `catalog` |
| **Core**       | Screen format, validator, edit commands and code export. Pure functions, no I/O | `spec`                                      |
| **Builder**    | React app. Generates its controls from the catalog                              | `apps/builder`                              |
| **MCP server** | Serves screens and component facts to agents over stdio                         | `mcp-server`                                |
| **Adapters**   | The only code that knows a library by name: how to load, render and import it   | `adapter-*`, `design-systems/*`             |

[MCP](https://modelcontextprotocol.io) is the open standard that lets AI agents call tools.

### 1. From types to a catalog

The extractor walks the library's types with the TypeScript compiler. Docgen tools were too lossy: they return the
name of a type, and we need its allowed values.

- **Nothing is dropped silently.** A type a screen can't hold, such as a callback, is kept and marked with the reason.
  Agents see it as "set in code".
- **People decide what types can't say:** which props designers see, and that a `TableRow` belongs in a table body.
  These rules are data. A rule that no longer matches anything fails the extraction, so an upgrade can't quietly
  break them.
- **Storybook is optional** and adds categories, descriptions and examples. Stories are parsed, never run.

The result is committed to git, so an upgrade shows up as a diff you can review. Here is part of `Button`:

```json
{
  "name": "Button",
  "props": {
    "fullWidth": { "type": { "kind": "boolean" } },
    "variant": { "type": { "kind": "enum", "values": ["filled", "light", "outline", "…"] } }
  }
}
```

### 2. From a catalog to a screen

The builder draws your real components in a separate frame, so your CSS and its own never mix. Every edit is a
command applied by the core. The "Send invite" button in the screenshot is saved as:

```json
{
  "component": "Button",
  "id": "n8",
  "props": { "fullWidth": true },
  "slots": { "children": ["Send invite"] }
}
```

The file also names the exact library version it was made with, so an upgrade never changes a screen silently.

**One validator** runs in the builder, the CLI and the MCP server. It checks props, values, required settings and
nesting, and returns every problem with its path. The message is written so that an agent can fix it without asking:

```text
regions.main[0].slots.children[0].slots.children[0].props.variant:
  Button.variant must be one of: "white", "transparent", "filled", …
```

### 3. From a screen to code

The agent has five read-only tools: `list_screens`, `get_screen`, `list_components`, `get_component` and
`validate_spec`. It can take a screen as JSON, a readable outline or TSX:

```text
<Button fullWidth>Send invite</Button>
```

The TSX is generated by fixed rules, not by a model, so the same screen always gives the same code. The agent's work
is what a generator can't know: data, events, routing and fitting your codebase.

Two optional extras:

- **Visual check.** `compare_screen` opens the built page in Chromium, compares it with the design and outlines the
  differences.
- **Agents editing screens.** Each write carries the version the agent read, a hash of the file. If someone saved in
  the meantime, the write is refused. A screen with problems is refused too, unless it's marked as a draft.

### 4. When the library changes

`pnpm cli diff` compares two catalogs and checks every saved screen against the new one. It exits with 1 when
something would break, so your CI can block the merge. An example, slightly shortened:

```text
Button
  ~ prop variant: values added subtle; removed outline

signup: 1 issue
  regions.main[0].slots.children[0].props.variant: Button.variant must be one of: "filled", "light", "subtle".

1 saved screen would break.
```

### Security

- **Everything runs on your machine.** There is no backend, no database and no telemetry of our own. Only your coding
  agent talks to a model.
- **Agents can only read by default.** The write tools aren't even listed until you start the server with
  `--allow-writes`.
- **Credentials stay yours.** Private libraries are fetched with your own npm and git sign-in. Screen Builder never
  asks for them or stores them.
- **Install scripts are blocked** when a library is added. The library's own code does run in the builder, as it does
  in your app, so add only libraries you trust.
- **Other websites can't write.** The builder's local API refuses changes that don't come from its own page.

### What adopting it costs

- **To start:** one `design-system.json` per library, written by the wizard. MUI's is 186 lines for 9 components,
  plus a 30-line wrapper because of how MUI injects its CSS.
- **To keep:** re-run the extraction when you upgrade the library, and review the diff.
- **To leave:** the exported code imports your library and nothing from Screen Builder. Your app never depends on it.

### Decisions and trade-offs

| We chose                                                                                              | Because                                                        | The cost                                            |
| ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------- |
| [Files in git](docs/adr/0020-screens-as-files.md), no database                                        | Designs get history, branches and review with no server to run | No live co-editing, and no hosted version           |
| [A neutral catalog format](docs/adr/0007-neutral-ir-and-emitters.md)                                  | A new library needs no change to the builder or the MCP server | One more format to maintain                         |
| [Our own validator](docs/adr/0010-validator-on-ir-with-agent-errors.md), not only JSON Schema         | Nesting rules, and messages an agent can act on                | A second implementation, tested against JSON Schema |
| [Screens pinned to a version](docs/adr/0013-pinned-specs.md)                                          | Upgrades are visible and deliberate                            | Old catalogs stay in the repository                 |
| [The canvas in an iframe](docs/adr/0028-canvas-in-an-iframe.md)                                       | Full CSS isolation, and real device widths                     | Drag and drop has to work across two documents      |
| [Libraries described by data](docs/adr/0034-adding-a-design-system-through-a-wizard.md), not adapters | Adding one doesn't need someone who knows our code             | Unusual libraries still need a little code          |

All 36 decisions are [written down](docs/adr/README.md), with the options we turned down.

### How we keep it correct

- **Package boundaries are tested.** A test fails if a package imports something it isn't allowed to. For example,
  the MCP server can't depend on the TypeScript compiler, so it stays small and starts fast.
- **The core is pure**, so its tests are tables of input and expected output, with almost no mocks.
- **Generated output is compared with reviewed files,** and the exported TSX has to compile.
- **About 1,900 unit and integration tests**, 18 browser tests of the full flow, and the accuracy measurement above.

## Use your own design system

Click **Add design system** in the builder. The wizard reads your library, suggests components and settings, shows
them live, and runs checks before you save.

![The wizard's Props step, where you choose what designers can change on a Card](docs/images/add-design-system/4-props.png)

Your library can come from:

- a **folder** on your computer
- an **npm package**, from a private registry too
- a **git repository**, private ones too

Mantine, shadcn/ui and MUI are already set up, with a selection of their components. The
[guide](docs/adding-a-design-system.md) covers each step.

## Limits

- **It runs on your computer.** There is no hosted version and no accounts. Teams share screens through git.
- **It designs the interface, not the behavior.** Data, events and navigation are written in code afterwards.
- **React only**, with three page layouts: single column, sidebar and two columns.
- **You can't edit a saved design system in the builder yet**, only view and upgrade it. To change its components or
  settings, edit its `design-system.json`.
- **Private npm registries** are tested against a local one, not yet against a hosted company registry.
- **No CI pipeline in this repository yet.** The checks run locally with `pnpm check` and `pnpm e2e`.

## More commands

| I want to                                     | Do this                                                         |
| --------------------------------------------- | --------------------------------------------------------------- |
| Export a screen as code or a readable outline | `pnpm cli export login --format tsx` (or `markdown`, `json`)    |
| Check a screen                                | `pnpm cli validate login`                                       |
| See what a library upgrade breaks             | `pnpm cli diff <old catalog> <new catalog>`                     |
| Compare a built page with its design          | `pnpm cli compare login --url <page URL>` (1, 2)                |
| Write agent instructions into `AGENTS.md`     | `pnpm cli agent-docs`                                           |
| Let agents change screens                     | Add `--allow-writes` to the MCP command                         |
| Show screens inside a chat app                | Add `--preview <path to preview.html>` to the MCP command (1)   |
| Let agents compare their work with the design | Add `--preview <path to preview.html> --browser` (1, 2)         |
| Measure accuracy yourself                     | `pnpm harness run --yes`. It calls the model, so it costs money |

1. First run `pnpm build:preview`. It writes `apps/builder/dist-preview/preview.html`.
2. Needs Chromium: `pnpm --filter @screen-builder/screenshot exec playwright install chromium`.

Run `pnpm cli --help` for every option.

## For contributors

```text
apps/builder       the visual builder
apps/harness       the accuracy measurement
apps/demo          example screens, built from saved designs
packages/          the core: catalog, screens, extractor, validator, MCP server, CLI
design-systems/    design systems described by data
catalogs/          generated catalogs, committed
screens/           saved screens
docs/              design, decisions and guides
```

Built with TypeScript, React 19, Vite, Zustand, Zod, Vitest, Playwright and Biome, in a pnpm workspace. The
packages have no build step: Node runs the TypeScript directly.

```bash
pnpm check   # lint, types and tests
pnpm e2e     # browser tests
```

- [Design document](docs/DESIGN.md): formats, packages and milestones in full
- [Decision records](docs/adr/README.md)
- [Contributing](CONTRIBUTING.md) and the [agent guide](AGENTS.md)
- [A recorded agent session](docs/agent-session.md), step by step

**Status:** v3 is built (milestones M0 to M11). See the [milestones](docs/DESIGN.md#17-milestones).

## License

MIT. Mantine is MIT licensed, © 2021 Vitaly Rtishchev; see [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES/).
