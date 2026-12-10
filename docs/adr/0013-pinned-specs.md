# 13. Specs are pinned to a catalog version

Status: accepted · Date: 2026-12-09

## Context

When a design system changes, it must be possible to tell a wrong spec from a spec that became invalid.

## Decision

Every spec declares `specVersion` and `designSystem: { name, version }`, and is validated against that catalog. The CLI can re-validate specs against a newer catalog and list what broke. shadcn/ui versions are the style name plus a content hash.

## Alternatives considered

Unpinned specs, always validated against the current catalog.

## Consequences

Old catalogs stay in the repository while specs reference them. Upgrades become a visible step.
