# Contributing

## Before you push

```bash
pnpm check        # lint + typecheck + test
pnpm format       # apply Biome fixes
```

## Code style

Biome formats and lints everything (`biome.json`). It enforces:

- 2-space indent, lines up to 100 characters
- single quotes, spaces inside braces (`{ a }`), parentheses on every arrow parameter (`(x) => x`)
- sorted imports

Things Biome can't enforce:

- **Comments.** Exported types, functions and options get a JSDoc comment (`/** */`) saying what they are
  for. Don't add comments that repeat what the code does. A short comment is fine for a non-obvious "why".
- **Tests sit next to the code** they test: `validate.ts` and `validate.test.ts`.
- **Imports inside a package use the `.ts` extension** (`./validate.ts`). Other packages are imported by name
  (`@screen-builder/catalog`).
- **Erasable TypeScript only**: no `enum`, `namespace` or constructor parameter properties. Node runs the
  sources directly ([ADR 15](docs/adr/0015-toolchain.md)).
- **Package boundaries** come from [DESIGN.md §4](docs/DESIGN.md#4-architecture) and are checked by
  `tooling/boundaries.test.ts`.
- **Versions are exact.** `pnpm add` saves them without `^` or `~`.

## Commits

Short [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): message`.

- type: `feat`, `fix`, `docs`, `test`, `refactor`, `chore`
- scope: the package or app name, left out for repository-wide changes

```
feat(spec): add layout validation
fix(builder): keep selection after undo
docs: explain screen storage
chore: pin vitest
```

One subject line, in the imperative, lowercase after the colon, no full stop. Add a short body only when
the reason isn't obvious.

## Design changes

Decisions live in [`docs/adr/`](docs/adr/README.md). A change to an accepted decision gets a revised or new
ADR in the same change.
