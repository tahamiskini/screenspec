# 19. Predefined layouts are part of the spec

Status: accepted · Date: 2026-12-10

## Context

The brief asks for components placed "inside predefined layouts". A layout could be a builder-only frame, a component from the design system, or part of the spec.

## Decision

A spec names a `layout` and fills its named `regions` instead of having one `root` node. v1 has three layouts: `single-column` (header, main), `sidebar` (header, sidebar, main) and `two-column` (header, left, right). The layout list lives in the `spec` package as data. Layouts are design-system-neutral and render with CSS grid.

## Alternatives considered

Builder-only frames (the saved spec and the MCP output would lose where things go). Layouts as design system components such as Mantine `AppShell` (ties layouts to one design system). Free-form positioning (hard to turn into real code).

## Consequences

The validator checks layout and region names. The TSX export writes a small CSS grid wrapper. Adding a layout is a data change. Agents see the regions in `get_screen`.
