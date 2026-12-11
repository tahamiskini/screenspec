# Upgrade fixture

A tiny design system, `acme`, in two versions, for trying `diff` (DESIGN.md scenario 5) without a real upgrade.
Run from the repository root:

```bash
pnpm cli diff acme@1.0.0 acme@2.0.0 --catalogs packages/cli/fixtures/upgrade/catalogs --screens packages/cli/fixtures/upgrade/screens
```

What changed in 2.0.0:

- `Button` variant `outline` was removed and `subtle` added.
- `Card` gained a `shadow` prop.

The screens:

- `signup` uses `<Button variant="outline">`, so it breaks (exit code 1).
- `settings` uses `variant="filled"`, so it is unaffected.

The files are written by hand, not extracted, and the CLI test (`src/upgrade.test.ts`) pins the output.
