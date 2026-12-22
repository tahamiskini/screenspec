# 32. Agents write screens over MCP

Status: accepted · Date: 2026-12-15 · Revises: ADR 6 (five read-only tools)

## Context

ADR 6 kept the MCP server read-only in v1: the builder was the only writer, and `save_screen` was left as a v2
candidate that "would reuse the builder's edit operations". v2 lists it in the milestones. With it a person
can ask their agent "add a phone field to the invite form" and see the change in the builder, and an agent
can draft a new screen for a designer to finish.

Two writers to one folder bring problems the builder alone never had:

- An agent can overwrite edits someone made in the builder after the agent read the screen.
- An agent that sends a whole screen for a one-prop change can drop or rename nodes by accident, and spends
  tokens on the parts it didn't change.
- A screen with mistakes (`variant="neon"`, a missing required prop) should not be saved without anyone
  noticing.
- Existing setups, including the accuracy harness (ADR 31), expect the server to change nothing.

## Decision

**1. Two write tools.**

| Tool          | Input                                 | Use                                                      |
| ------------- | ------------------------------------- | -------------------------------------------------------- |
| `save_screen` | `{ name, spec, version?, draft? }`    | Create a screen, or replace one whole                    |
| `edit_screen` | `{ name, version, commands, draft? }` | Change part of a screen with the builder's edit commands |

Both return `{ version, issues }` after a write, or an error value and no write. `edit_screen` takes the
`spec` package's `Command` list (`addNode`, `removeNode`, `moveNode`, `setProp`, `setSlotText`, …), parsed with
Zod, applied in order with `applyCommand` as one change. A command that can't apply (an unknown node id, a
slot the component lacks) stops the edit, names the failing step, and writes nothing. In `addNode`, node ids
may be left out; the server gives them fresh ids, which the result lists.

**2. Writes check a version stamp.** `get_screen` and `list_screens` return each screen's `version`: a short
hash of the file's bytes. A write sends back the version it read. If the file changed since, the write is
refused with a `conflict` error, and the agent reads the screen again. `save_screen` without a version only
creates: it is refused if the screen already exists. The builder's dev API uses the same check, so neither
writer silently overwrites the other, and files are written atomically (a temporary file, then a rename).

> **Amendment, 2026-12-23 (two processes).** The builder and the MCP server are separate processes, each with its own
> store, and the version check and the write were one step only inside a store. Two saves at the same moment could both
> pass the check, and the later one silently won. A save now holds a lock file, `<name>.screen.json.lock`, from the
> check to the write. The lock names its owner: if that process has died, the next save takes the lock over at once,
> and any lock older than 30 seconds counts as abandoned. A save that waits more than 5 seconds writes nothing and
> returns `busy` (HTTP 503). Programs that don't use the store, such as an editor or `git pull`, don't take the lock:
> their changes are still caught by the version check, except in the few milliseconds of a save.
> A lock library was left out: it is about a hundred lines, and the store has no other dependencies.

**3. Issues block a write unless it is a draft.** After the change, the spec is validated against the catalog
it names. If there are issues, nothing is written and the issues are returned, unless the write says
`draft: true`; then it is saved, and the issues come back with the result. Malformed input (not a spec at all)
is always refused.

**4. Writing is off unless the server is started with `--allow-writes`.** Without the flag the two tools
aren't listed at all, so existing setups and the harness keep five read-only tools. `agent-docs` mentions the
flag, and the server's instructions describe the write flow only when writes are on: `get_screen` →
`edit_screen` (or `save_screen` for a new screen) → fix any issues it returns.

## Alternatives considered

- **Whole screens only** (`save_screen`): one tool, but every small change rewrites the whole screen, which
  costs tokens and invites accidental changes to nodes the agent didn't mean to touch.
- **Edit commands only:** safe for edits, but creating a screen would take dozens of `addNode` steps.
- **Last write wins:** simpler, but an agent could wipe out builder edits, with git as the only way back.
- **Always allow issues, like the builder:** agents would leave broken screens behind without noticing.
- **Always refuse issues:** blocks half-finished drafts that a designer is meant to complete.
- **Writes on by default:** every connected agent could change screens, including ones only meant to read.
- **Backup files next to each screen:** git already keeps history; a stale `.bak` folder adds clutter.

## Consequences

- `screens-store` gains `version` on loaded screens and an `expectedVersion` on `save`, with a `conflict`
  error. Atomic writes replace the current direct write.
- The builder sends the version it loaded when saving, and shows "this screen changed on disk" on a conflict
  instead of overwriting. It should also refetch a screen when the window regains focus, so it shows an
  agent's change without a reload.
- The MCP server's contract tests cover both tools: create, edit, conflict, draft, refused issues, unknown
  node ids, and the tools missing without `--allow-writes`.
- ADR 6's "screens are written only by the builder" holds only when writes are off. DESIGN.md §13 and the
  README describe the flag and the two tools.
- A later harness condition could measure how well agents edit screens, not only implement them.
