# 18. Builder internals: the spec is the state, edits are commands, controls are generated

Status: accepted · Date: 2026-12-10

## Context

The builder edits a component tree, needs undo, must generate a props panel for any catalog component, and must not crash when a component throws on bad props. Drag and drop is wanted, but it slows down the first working version.

## Decision

- **State** is `{ spec, selection, past, future }` (the selection is a node, a region or nothing). The spec is the single source of truth. No parallel UI tree.
- **Edits are commands** (`addNode`, `removeNode`, `moveNode`, `setProp`, `setSlotText`, `setLayout`), implemented as pure functions `(spec, command) → spec` in the `spec` package. Undo and redo keep previous specs.
- **The props panel is generated** by a dispatch table from `TypeNode` kind to control. Opaque props (callbacks, ...) are shown as not editable, with the reason.
- **Click first, drag later.** v1 adds components by clicking and moves them with up/down buttons. dnd-kit is added in M3 and issues the same commands.
- **Each canvas node has an error boundary.** The canvas renders in the same document in v1.

## Alternatives considered

A UI-specific tree synced to the spec (two sources of truth). Mutable state with a state library (undo becomes manual). Hand-written forms per component (breaks "stays in sync with the library"). Drag and drop from day one (best demo, slowest start). An iframe canvas now (style and crash isolation, but postMessage plumbing with only one design system to isolate).

## Consequences

Edit logic is tested without a browser and can be reused by the CLI and a v2 `save_screen` MCP tool. Adding drag and drop changes input handling only. An iframe becomes worth it when a second design system brings global styles (v2).
