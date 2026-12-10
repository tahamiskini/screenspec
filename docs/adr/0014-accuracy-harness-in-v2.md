# 14. The accuracy harness moves to v2

Status: accepted · Date: 2026-12-09 · Revised: 2026-12-10

## Context

The claim that agents make fewer design system mistakes with the MCP server can't be checked with `tsc`: `variant="neon"` compiles in Mantine because of `string & {}`. Revision 1 made an automated harness a v1 deliverable: 10 prompts × 2 conditions × 3 repeats with the Claude Agent SDK, scored by a JSX-to-spec parser. The builder now takes that room in v1.

## Decision

The harness and its JSX-to-spec parser are v2. v1 demonstrates the handoff with a recorded Claude Code session instead. The harness design from revision 1 is kept as the v2 plan.

## Alternatives considered

Keep the harness in v1 (too much next to the builder). A smaller manual comparison in v1 (results too noisy to claim anything).

## Consequences

v1 makes no measured accuracy claims. The README says the harness is planned. Runs will cost money and need the user's API key when it's built.
