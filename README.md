# Screen Builder

A visual screen builder on top of a real design system, with an MCP handoff to AI coding agents.

PMs and designers build screens from the design system's real components, in predefined layouts, with
property controls generated from the components' TypeScript types and Storybook stories. Screens are saved as
JSON specs. AI coding agents read those specs through an MCP server and implement them with the right
components and props.

> **Status: M4 next.** M3 is done: the builder has drag and drop, undo and redo, issues shown on the canvas,
> a live view page, and Markdown, TSX and JSON exports from the toolbar and the CLI. A Playwright smoke test
> covers the full flow. The catalog has 10 Mantine components plus the `Card.Section` and `Table.*` parts.
> [`apps/demo`](apps/demo) has two screens implemented through MCP: a login screen and a team members screen
> with a form and a table. See the [milestones](docs/DESIGN.md#17-milestones).

## Try it

Build a screen: run `pnpm dev`, open http://localhost:5180, add components, name the file and save. Screens
land in `screens/`.

Hand it to an agent: add the MCP server to Claude Code from the repository root, then ask it to implement a
saved screen.

```bash
claude mcp add screen-builder -- node packages/mcp-server/src/main.ts --catalog catalogs/mantine@9.9.0 --screens screens
```

The server offers five read-only tools: `list_screens`, `get_screen`, `list_components`, `get_component` and
`validate_spec`.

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

## Docs

- [Design](docs/DESIGN.md): what v1 is, architecture, formats, milestones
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
  screens-store      saved screens in screens/
  cli                extract, validate, export, schema, diff, agent-docs
  mcp-server         tools for AI coding agents
apps/
  builder            the visual builder
  storybook          stories for the catalog's components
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

| Script           | What it does                                  |
| ---------------- | --------------------------------------------- |
| `pnpm test`      | Vitest, all packages                          |
| `pnpm lint`      | Biome lint and format check                   |
| `pnpm format`    | Biome fixes                                   |
| `pnpm typecheck` | `tsc --noEmit` for the repo and every package |

Internal packages have no build step: they export TypeScript sources, which Node 24, Vite and Vitest run
directly ([ADR 15](docs/adr/0015-toolchain.md)).

## License

MIT. Mantine is MIT licensed, © 2021 Vitaly Rtishchev; see [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES/).
