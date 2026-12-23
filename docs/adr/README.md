# Architecture decisions

Status of all records: **accepted** on 2026-12-10, with [DESIGN.md](../DESIGN.md).

Revision 2 (2026-12-10) aligned v1 with the project brief: the builder, Storybook input and saved screens over
MCP are in v1; shadcn/ui and the accuracy harness move to v2. Revised records say so under their status line
and describe what revision 1 decided under "Alternatives considered".

The project was called Screen Builder until 2026-12-23, when it became Screenspec. Records from before keep the old
name, and so do the package names (`@screen-builder/...`), the CLI and the MCP server (`screen-builder`).

| #   | Decision                                                                                                                  |         |
| --- | ------------------------------------------------------------------------------------------------------------------------- | ------- |
| 1   | [Rewrite the v0 spike](0001-rewrite-the-v0-spike.md)                                                                      |         |
| 2   | [Two users: people in the builder, AI agents through MCP](0002-two-users.md)                                              | revised |
| 3   | [Pluggable design systems, with Mantine in v1](0003-pluggable-design-systems.md)                                          | revised |
| 4   | [A pnpm workspaces monorepo](0004-workspaces-monorepo.md)                                                                 | revised |
| 5   | [The generated catalog is committed](0005-committed-catalog.md)                                                           |         |
| 6   | [MCP v1 serves saved screens, the catalog and validation](0006-mcp-scope.md)                                              | revised |
| 7   | [A design-system-neutral IR, with emitters for each output](0007-neutral-ir-and-emitters.md)                              |         |
| 8   | [Curation is a separate, declarative step](0008-separate-curation-step.md)                                                |         |
| 9   | [Fixtures and golden files are the main tests](0009-fixture-and-golden-tests.md)                                          |         |
| 10  | [Validate on the IR and return actionable errors](0010-validator-on-ir-with-agent-errors.md)                              |         |
| 11  | [Spec nodes separate props from slots](0011-props-vs-slots.md)                                                            |         |
| 12  | [Compound components are first-class, with containment rules](0012-compounds-with-containment.md)                         |         |
| 13  | [Specs are pinned to a catalog version](0013-pinned-specs.md)                                                             |         |
| 14  | [The accuracy harness moves to v2](0014-accuracy-harness-in-v2.md)                                                        | revised |
| 15  | [pnpm, TypeScript 6, Vitest and Biome](0015-toolchain.md)                                                                 |         |
| 16  | [Build a vertical slice first](0016-vertical-slice-first.md)                                                              | revised |
| 17  | [v1 ships a visual builder](0017-builder-in-v1.md)                                                                        | revised |
| 18  | [Builder internals: spec as state, commands, generated controls](0018-builder-internals.md)                               | new     |
| 19  | [Predefined layouts are part of the spec](0019-layouts-in-the-spec.md)                                                    | new     |
| 20  | [Saved screens are JSON files in `screens/`](0020-screens-as-files.md)                                                    | new     |
| 21  | [Storybook supplies the list and examples; TypeScript supplies types](0021-storybook-source.md)                           | new     |
| 22  | [Exports to Markdown and TSX, plus a live view](0022-exports-and-live-view.md)                                            | new     |
| 23  | [Code-level patterns: errors, input checks, walker, ids](0023-code-patterns.md)                                           | new     |
| 24  | [Builder state: Zustand around pure commands, own immutable helpers](0024-builder-state.md)                               | new     |
| 25  | [Drag and drop: dnd-kit core, with our own drop-target logic](0025-drag-and-drop-with-dnd-kit-core.md)                    | new     |
| 26  | [`agent-docs` and `diff`: a marked block, and catalog diffs in `catalog`](0026-agent-docs-and-diff.md)                    | new     |
| 27  | [Several design systems at once](0027-several-design-systems.md)                                                          | new     |
| 28  | [The canvas renders in an iframe, with device widths](0028-canvas-in-an-iframe.md)                                        | new     |
| 29  | [The builder's panels use shadcn/ui on Tailwind](0029-panels-on-shadcn.md)                                                | new     |
| 30  | [Spacing in screens](0030-spacing-in-screens.md)                                                                          | new     |
| 31  | [The accuracy harness](0031-accuracy-harness.md)                                                                          | new     |
| 32  | [Agents write screens over MCP](0032-writing-screens-over-mcp.md)                                                         | new     |
| 33  | [A screen preview as an MCP App](0033-screen-preview-as-an-mcp-app.md)                                                    | new     |
| 34  | [Adding a design system through a wizard](0034-adding-a-design-system-through-a-wizard.md)                                | new     |
| 35  | [A visual check of built screens](0035-visual-check-of-built-screens.md)                                                  | new     |
| 36  | [Private sources: a realistic fixture, a private registry and a git repository](0036-private-sources-git-and-registry.md) | new     |
| 37  | [Comparing with Figma and Storybook](0037-comparing-with-figma-and-storybook.md)                                          | new     |
