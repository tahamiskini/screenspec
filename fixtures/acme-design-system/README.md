# @acme/design-system

A fixture, not a product: a realistic small team component library (`Button`, `TextField`, `Card` with
`Card.Header`, `Card.Body` and `Card.Footer`, `Badge`, `Alert`, a `ThemeProvider` with design tokens as CSS
variables, one stylesheet and one runtime dependency, `clsx`). It is the library of
[ADR 36](../../docs/adr/0036-private-sources-git-and-registry.md): added through the wizard from this folder
(M9), published to the registry fixture (M10) and served by the git fixture (M11).

`design-systems/acme/` describes it.

## Built output is committed

The wizard and the tests read `dist/` (`.js`, `.d.ts` and `styles.css`), so it is tracked in git even though
`dist` is ignored everywhere else. After changing `src/`, run `pnpm --filter @acme/design-system build` and
commit the result; a test fails when `dist/` differs from a fresh build.
