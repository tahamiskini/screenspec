# 24. Builder state: Zustand around pure commands, own immutable helpers

Status: accepted · Date: 2026-12-10

## Context

The builder holds one screen's spec (20 to 300 nodes), the selection, undo and redo history, an unsaved flag
and validation issues. Typing in the props panel changes the spec on every key, so only the edited node
should redraw. Keyboard shortcuts and drag-and-drop handlers also need to run commands from outside React
components. The edit logic itself is already pure commands in `spec` (ADR 18).

## Decision

- **Zustand** holds the editor state. One store per editor, created in a Provider, so each test and each
  open screen gets its own. Components read slices with selectors, so typing redraws only the edited node.
  The store's only write action is `run(command)`, which calls the pure command and records history.
- **Undo** keeps previous specs (cheap with structural sharing). Edits to the same prop of the same node in
  quick succession merge into one undo step, so typing "Save" is one step, not four.
- **Own immutable helpers** in `spec`: `updateNode`, `insertNode`, `removeNode`, `moveNode`. They copy only
  the path from the root to the changed node and keep every other object as is. Spec types are `readonly`,
  so accidental mutation is a compile error.

## Alternatives considered

`useReducer` + Context (no dependency, but needs split contexts and careful memoization to keep typing fast,
and is awkward to call from outside components). Redux Toolkit (best devtools and well known, but heavier,
and its slices and built-in Immer overlap with our pure commands). Immer (shorter commands, automatic
sharing and patches, but a dependency in `spec`, which the MCP server and CLI also load, and proxy drafts
are harder to debug).

## Consequences

Zustand is a dependency of `apps/builder` only. Because the commands are pure, replacing the store later
only touches the builder's wrapper. The structural-sharing helpers need tests that check unchanged branches
keep their identity.
