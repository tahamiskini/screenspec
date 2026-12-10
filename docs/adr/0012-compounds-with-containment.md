# 12. Compound components are first-class, with containment rules

Status: accepted · Date: 2026-12-09

## Context

Mantine has compounds (`Table.Thead`, `Card.Section`). shadcn/ui is mostly compounds (`Card`, `CardHeader`, `CardTitle`, `CardContent`). Agents make structural mistakes, like a row outside a table body.

## Decision

Each part is its own catalog component. Curation declares allowed parents and children. The validator reports `invalid_parent` and `invalid_child`.

## Alternatives considered

First-class with no rules (misses a class of errors). Out of v1 (leaves most of shadcn/ui unusable).

## Consequences

Containment rules are hand-written in curation files, because neither design system exposes them as types. JSON Schema can't express them.
