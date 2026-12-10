# 11. Spec nodes separate props from slots

Status: accepted · Date: 2026-12-09 · Revised: 2026-12-10

## Context

Renderable props (`children`, `leftSection`, `label`) hold other components. Putting nested nodes inside `props` mixes data with the tree.

## Decision

A node is `{ component, props, slots, id? }`. `props` holds plain data. Every renderable prop becomes a named slot holding a list of strings and nodes. Normalization does this conversion generically.

## Alternatives considered

Nodes inside props, closer to JSX.

## Consequences

Validation, the exports and the builder (text inputs for text slots, drop zones for component slots) work from one explicit tree. Converting JSX to a spec has to map renderable props to slots.
