# 8. Curation is a separate, declarative step

Status: accepted · Date: 2026-12-09

## Context

Some decisions can't be extracted: which inherited props to drop, which open unions to close, where `children` goes, what may nest inside what. In v0 these lived as global sets inside generic code.

## Decision

Extraction stays faithful. Each adapter ships a typed curation file (`defineCuration({...})`) that the generic engine applies. Overrides that match nothing fail the extract.

## Alternatives considered

Rules inside each adapter (simpler, and how v0 ended up mixing concerns).

## Consequences

Design system decisions are reviewable data. When the design system changes, stale overrides are reported instead of silently doing nothing.
