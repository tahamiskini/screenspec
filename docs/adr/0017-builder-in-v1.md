# 17. v1 ships a visual builder

Status: accepted · Date: 2026-12-09 · Revised: 2026-12-10

## Context

The brief's first deliverable is a builder: a catalog, a canvas with live components in predefined layouts, a generated props panel, and save and load. Revision 1 of this record limited v1 to a read-only preview.

## Decision

`apps/builder` is a Vite + React app with a component list from the catalog, a canvas, a generated props panel, save and load, exports, and a read-only live view route. It's a standalone app, not a Storybook addon. Internals are in ADR 18.

## Alternatives considered

Read-only preview only (revision 1: doesn't meet the brief). A Storybook addon (ties the builder to Storybook's UI and release cycle, and makes the canvas and layouts harder to control).

## Consequences

The builder is the largest single piece of v1, so the harness and the second design system move to v2. The live view route covers what the preview did.
