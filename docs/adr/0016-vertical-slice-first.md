# 16. Build a vertical slice first

Status: accepted · Date: 2026-12-09 · Revised: 2026-12-10

## Context

The architecture has many layers. Building them one at a time hides integration problems until the end.

## Decision

M1 takes three Mantine components (`Card`, `Title`, `Button`) through every layer: extraction, curation, catalog, validator, one layout, the builder with click-to-add and a generated props panel, save to `screens/`, and the MCP server. Later milestones widen it.

## Alternatives considered

Layer by layer (each layer complete before the next).

## Consequences

The first milestone ends with the whole story working: build a screen, save it, and have Claude Code implement it through MCP. Early layers stay incomplete until M2.
