# 21. Storybook supplies the component list, categories and examples; TypeScript supplies types

Status: accepted · Date: 2026-12-10

## Context

The brief says the builder reads the component list and prop definitions from Storybook and TypeScript metadata. Storybook's `argTypes` come from docgen tools, which lose detail: the v0 spike found react-docgen-typescript returns type names, not allowed values. Mantine doesn't ship stories in its npm package.

## Decision

- `apps/storybook` holds our stories for the catalog's Mantine components. It stands in for the company's documented design system.
- A design-system-neutral `storybook-source` package reads the built Storybook's index and story files **statically** (parsed with the TypeScript compiler, never run). It supplies which components exist, categories from titles, descriptions, and example args.
- Prop types still come from TypeScript through the adapter. A new `enrich` stage merges the two.
- Without a Storybook, the curation file's component list is used.
- Example args are validated against the catalog, so stale stories fail the extract.

## Alternatives considered

Skip Storybook (simpler, but the brief names it). Take types from Storybook `argTypes` (lossy). Run Storybook and query it (slower, needs a browser or server in the pipeline).

## Consequences

New package, new pipeline stage, and stories to write for every catalog component. Storybook's file formats change between majors, so the version is pinned and the exact files are confirmed from Storybook's documentation at the start of M2.
