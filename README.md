# Screen Builder

A visual screen builder on top of a real design system, with an MCP handoff to AI coding agents.

![Building a sign-in screen in the builder: drag in a title, a card with email and password fields and a full-width button, then save](docs/demo.gif)

PMs and designers build screens from the design system's real components, in predefined layouts, with
property controls generated from the components' TypeScript types and Storybook stories. Screens are saved as
JSON specs. AI coding agents read those specs through an MCP server and implement them with the right
components and props.

> **Status: v2 done.** v1 (M0–M4) brought drag and drop, undo and redo, issues on the canvas, a live view
> page, Markdown, TSX and JSON exports, `agent-docs` and `diff` in the CLI, a Playwright smoke test and a
> [recorded agent session](docs/agent-session.md). v2 adds a second design system (shadcn/ui, ADR 27), an
> iframe canvas (ADR 28), spacing stacks (ADR 30), the [accuracy harness](#measured-accuracy) (ADR 31),
> `save_screen` and `edit_screen` over MCP behind `--allow-writes` (ADR 32), and a screen preview as an MCP App
> behind `--preview` (ADR 33). v3 is in progress. Done: a design system described by data
> (M5, ADR 34), the wizard (M6), an npm source proven with MUI and the
> [guide](docs/adding-a-design-system.md) (M7), a visual check of built screens (M8, ADR 35), a realistic
> fixture library (M9, ADR 36), and private npm registries that need a login, tested with the real pnpm (M10,
> ADR 36). A git source, private repositories included (M11), is built; only its by-hand check against a
> real private GitHub repository is still to do. See the
> [milestones](docs/DESIGN.md#17-milestones).

## How it works

```mermaid
flowchart TB
  subgraph pipeline["1. Catalog pipeline"]
    direction LR
    ts["Design system types<br/>adapter-mantine + extract-ts"]
    sb["Built Storybook<br/>storybook-source"]
    extract["pnpm extract<br/>+ curation"]
    cat["catalogs/ds@version/<br/>catalog.json, raw.json"]
    ts --> extract
    sb -->|"categories, descriptions, examples"| extract
    extract --> cat
  end

  subgraph design["2. Design"]
    direction LR
    builder["apps/builder<br/>canvas, props panel, Export menu"]
    screens["screens/name.screen.json"]
    view["Live view<br/>/view/name"]
    builder -->|"save"| screens
    builder --> view
  end

  subgraph handoff["3. Handoff"]
    direction LR
    mcp["packages/mcp-server<br/>list_screens, get_screen,<br/>get_component, validate_spec"]
    agent["Coding agent<br/>for example Claude Code"]
    app["Your app<br/>apps/demo is the example"]
    mcp -->|"MCP tools"| agent
    agent -->|"writes code"| app
  end

  cli["CLI<br/>export, validate, schema, diff, agent-docs"]

  cat -->|"catalog + component map"| builder
  screens --> mcp
  cat --> mcp
  screens --> cli
  cli -.->|"agent-docs"| app
```

The catalog pipeline reads the design system's TypeScript types and its built Storybook, and `pnpm extract`
turns them into a catalog: a JSON list of components, props and examples that does not depend on any one
design system. The builder uses that catalog to show real components and property controls, and saves each
screen as a small JSON file in `screens/`. The MCP server hands the catalog and the saved screens to a coding
agent, which writes the real code in your app. The `spec` package holds the rules (validation, edit commands,
exports) shared by the builder, the CLI and the MCP server. The CLI covers the side jobs: exports, checks, the
catalog upgrade check and the agent setup. See [DESIGN.md §4](docs/DESIGN.md#4-architecture) for the details.

## Try it

Build a screen: run `pnpm dev`, open http://localhost:5180, add components, name the file and save. Screens
land in `screens/`.

Hand it to an agent: add the MCP server to Claude Code from the repository root, then ask it to implement a
saved screen.

```bash
claude mcp add screen-builder -- node packages/mcp-server/src/main.ts --catalogs catalogs --screens screens
```

The server offers five read-only tools: `list_screens`, `get_screen`, `list_components`, `get_component` and
`validate_spec`. Add `--allow-writes` to the command to let the agent change screens too, with `edit_screen` and
`save_screen`; each write sends back the `version` it read, so it never overwrites a change made in the builder.

Show a screen in a chat app: run `pnpm build:preview` (one self-contained HTML file in
`apps/builder/dist-preview/`), then add `--preview apps/builder/dist-preview/preview.html` to the command above.
That adds `preview_screen`. In Claude Desktop and claude.ai the chat shows the screen itself, drawn with the real
components; in Claude Code, which can't draw HTML, the tool returns the screen as a text outline.

Set up your agent: `pnpm cli agent-docs` writes a short marked block into `AGENTS.md` (or `--file CLAUDE.md`)
with the `claude mcp add` command, the agent flow and the rules. Run it again after an upgrade to refresh the
block, or with `--check` in CI to fail when it is out of date.

Check a design system upgrade: `pnpm cli diff <old> <new>` lists what changed between two catalogs and which
saved screens would break. [The fixture](packages/cli/fixtures/upgrade/README.md) has an upgrade that removes a
Button variant:

```bash
pnpm cli diff acme@1.0.0 acme@2.0.0 --catalogs packages/cli/fixtures/upgrade/catalogs --screens packages/cli/fixtures/upgrade/screens
```

Export it: the builder's Export menu downloads Markdown, TSX or JSON. The same exports run from the
repository root:

```bash
pnpm cli export login --format tsx        # a React component, printed to stdout
pnpm cli export login --format markdown   # a readable outline, with any issues
pnpm cli validate login                   # one line per issue, exit code 1 if there are any
pnpm cli schema --catalog mantine@9.9.0 --out spec.schema.json
```

## Measured accuracy

Does the MCP server help? The accuracy harness ([ADR 31](docs/adr/0031-accuracy-harness.md)) gives a fresh
Claude Code agent one saved screen and a blank app, then parses the code it writes back into a spec and
compares it with the design. Each screen runs with the MCP server, and as a baseline with only a screenshot
of the screen, which is what a developer usually gets.

Claude Sonnet 5.5, 5 screens (3 Mantine, 2 shadcn/ui), 3 runs per screen and condition, 2026-12-15
([full report](harness-results/2026-12-15-final/report.md)):

| Score (0–100)        | With MCP | Screenshot only |
| -------------------- | -------- | --------------- |
| Right components     | 100      | 86              |
| Right props and text | 100      | 68              |
| No invalid props     | 100      | 95              |
| Right spacing        | 99.9     | 41              |

All 30 runs built. With the MCP server, agents built every screen as designed, in fewer turns and at the
same cost (about $0.05 a run). With a screenshot, they built screens that look close but get a third of the
props and most of the spacing wrong, and reach for components the design system's catalog doesn't have.

MUI, added through the wizard, gives the same picture on 2 screens (12 runs, 2026-12-22,
[report](harness-results/2026-12-22-mui/report.md)): 100 on every score with MCP; 86, 66, 80 and 67 with a
screenshot, in the order of the table. The built page matches the design in 6 of 6 runs with MCP and in 2 of 6
with a screenshot.

What this does and doesn't show: `get_screen` can return a screen as starting TSX, and in these runs the
agents with MCP asked for it and kept it almost unchanged. So the MCP column shows that a design reaches the
code intact, not that an agent can rebuild it from a description.

Run it yourself with `pnpm harness run` (it calls the model, so it asks for `--yes` first).

## Docs

- [Design](docs/DESIGN.md): what v1 is, architecture, formats, milestones
- [Adding a design system](docs/adding-a-design-system.md): your own component library, through the wizard
- [Architecture decisions](docs/adr/README.md): one record per decision
- [Contributing](CONTRIBUTING.md): code style and commit messages
- [Agent guide](AGENTS.md): rules for AI coding agents working in this repo (`CLAUDE.md` imports it)

## Repository layout

```
packages/
  catalog            catalog IR, curation, catalog emitters
  spec               screen spec, layouts, validator, edit commands, exports
  extract-ts         TypeScript types → IR
  storybook-source   reads a built Storybook
  adapter-mantine    the Mantine adapter, curation file and component map
  adapter-shadcn     the shadcn/ui adapter: committed components, curation file and component map
  adapter-generic    reads design-systems/<name>/design-system.json: source, component map, stack
  check-kit          the checks a design system must pass, with fixes
  screens-store      saved screens in screens/
  cli                extract, validate, export, schema, diff, agent-docs
  mcp-server         tools for AI coding agents
design-systems/      design systems described by data (kite); found by the CLI and the builder, not registered
fixtures/            kite-ui, a small library that stands in for a team's own
apps/
  builder            the visual builder
  storybook          stories for the catalog's components
  demo               screens implemented by an agent through MCP
  harness            the accuracy harness: template apps, agent runner, code-to-spec scorer
tooling/             repository-wide tests (package boundaries, pinned versions)
docs/                design and ADRs
spike/v0/            throwaway first spike, deleted after M1
```

Allowed dependencies between packages are listed in [DESIGN.md §4](docs/DESIGN.md#4-architecture) and
enforced by `tooling/boundaries.test.ts`.

## Development

Requires Node 24 and pnpm 11.

```bash
pnpm install
pnpm check        # lint + typecheck + test
```

| Script           | What it does                                                                       |
| ---------------- | ---------------------------------------------------------------------------------- |
| `pnpm test`      | Vitest, all packages                                                               |
| `pnpm lint`      | Biome lint and format check                                                        |
| `pnpm format`    | Biome fixes                                                                        |
| `pnpm typecheck` | `tsc --noEmit` for the repo and every package                                      |
| `pnpm harness`   | The accuracy harness: `run`, `rescore`, `report`, `visual` (`run` calls the model) |

Internal packages have no build step: they export TypeScript sources, which Node 24, Vite and Vitest run
directly ([ADR 15](docs/adr/0015-toolchain.md)).

## License

MIT. Mantine is MIT licensed, © 2021 Vitaly Rtishchev; see [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES/).
