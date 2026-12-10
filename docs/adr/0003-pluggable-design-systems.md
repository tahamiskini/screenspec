# 3. Pluggable design systems, with Mantine in v1

Status: accepted · Date: 2026-12-09 · Revised: 2026-12-10

## Context

A tool tied to one design system is a demo. A pluggable one is reusable, but pluggability that's never tested with a second, different source is a claim, not a property. Revision 1 shipped Mantine and shadcn/ui in v1. Adding the builder to v1 (ADR 17) leaves no room for a second adapter.

## Decision

The catalog, spec, validator, builder and MCP server mention no design system. Design-system-specific code lives in three places: an adapter, a curation file, and a component map (rendering and imports). v1 ships Mantine only. shadcn/ui (source copied into projects, variants with `cva`, no semver) is the first v2 item, because it's structurally the most different.

## Alternatives considered

Mantine and shadcn/ui in v1 (revision 1: proves pluggability, but doubles extraction work next to the builder). Mantine only with no plan for a second.

## Consequences

Pluggability is a design rule in v1, enforced by package dependencies, and proven in v2. The shadcn milestone's diff must touch only its adapter, curation file and component map. Any other change is recorded as a design flaw.
