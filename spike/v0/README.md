# Screen Builder

A no-code screen builder that assembles screens from the components of a public design system
([Mantine](https://mantine.dev)), saves them as **validated JSON specs**, and will expose those specs to AI
coding agents through an **MCP server**.

> Status: step 1 of 6 is done (extractor). There is no UI and no MCP server yet.

## Pipeline

```
Mantine .d.ts types ─▶ component catalog ─▶ JSON Schema (from TS props)
                                                   │
                       Markdown export ◀─ validation ◀─ screen spec
                              │
                         MCP server ─▶ coding agent (Claude Code, Cursor)
```

| # | Stage | Status |
| - | --- | --- |
| 1 | Extract props from Mantine's types and generate one JSON Schema per component | done for 10 components |
| 2 | Screen spec format and validator | next |
| 3 | MCP server (`list_components`, `get_screen_spec`) | |
| 4 | Markdown export | |
| 5 | Builder UI: tree view and generated property editor | |
| 6 | Save / load and a live demo | |

## Try it

Requires Node 20+.

```bash
npm install
npm run extract     # writes schemas/generated/*.props.schema.json and reports/unmapped.md
npm run compare     # generated Button schema vs the hand-written one in schemas/hand/
npm run check       # all schemas compile under Ajv; valid specs pass, invalid ones fail
```

## How props are extracted

**Route taken: the TypeScript compiler API, reading the types shipped in `@mantine/core`.** Not Storybook.

- Mantine's Storybook lives only inside its monorepo (`.storybook/`, a Next.js app) and its stories are
  demos (the `Button` story has no `argTypes`), so there is no catalog to read, and the package on npm ships no
  Storybook metadata. Mantine's own docs generate prop tables from TypeScript types (its `mantine-docgen-script` depends on
  `react-docgen-typescript`).
- `react-docgen-typescript` was tried first and works (85 props for `Button`), but it reports type *names*
  (`ButtonSize`, `ReactNode`) instead of the resolved types. A schema needs the literal values, so the
  extractor walks the types with the TypeScript checker directly. `react-docgen-typescript` is still a
  dev dependency and can be dropped.
- Storybook's `index.json` + `argTypes` stays the plan for a design system that publishes them. The
  extractor's output (a schema per component) does not depend on where the props came from.

### Decisions

| Topic | Decision |
| --- | --- |
| Layout model | A screen is a tree of `{ component, props, children }`. `ReactNode` props (`children`, `leftSection`, `label`, ...) map to `#/$defs/Node`: text, a number, a component spec, or a list of those. |
| Open unions | Mantine types many props as `'a' \| 'b' \| (string & {})`. These become `anyOf: [{ enum }, { type: string }]`, so `color` accepts any CSS color. `variant` and `size` are treated as closed enums so that `variant: "neon"` is rejected (`CLOSED_OPEN_UNIONS` in `src/extract/config.ts`). |
| Inherited props | Left out: Mantine style props (`m`, `p`, `w`, ...), `className`, `style`, `classNames`, `styles`, `mod`, `data-*`, and React's HTML attributes, except a small allowlist (`id`, `name`, `placeholder`, `value`, ...). `variant` is kept. |
| `children` | Configured per component (`CHILDREN`). Mantine rarely declares it on `<Name>Props`. |
| Callbacks | Skipped, since JSON cannot hold code. They are listed in the report. |
| Large objects | Interfaces with more than 12 props, or nested deeper than 2 levels, become `{ type: object, "x-unmapped": "<TypeName>" }`. |
| Defaults | `@default 'sm'` becomes `default`. Expressions such as `theme.primaryColor` go to `x-default`. |
| Generics | Props interfaces are instantiated with their default type arguments (`SelectProps<string>`). |

### The hand-written schema check

`schemas/hand/Button.props.schema.json` was written from Mantine's `Button.d.ts` **before** the generator
existed. `npm run compare` reports no differences with `schemas/generated/Button.props.schema.json` (key
order, enum order and the root description are ignored). The comparer was also checked in the other direction:
changing one enum value makes it fail.

### What the real Mantine API looks like

The simplified `Button` in the design-systems primer was wrong in places that matter for this project:

- `variant` is **not** declared on `ButtonProps`. It comes from `StylesApiProps<ButtonFactory>`, and the allowed
  values are `filled`, `light`, `outline`, `transparent`, `white`, `subtle`, `default`, `gradient`.
- `size` is `xs`..`xl` plus `compact-xs`..`compact-xl`, not `sm | md | lg`.
- `ButtonProps` has no inherited DOM attributes. Text, Title and the other polymorphic components get
  `children` and HTML attributes from the element type, not from their props interface.

## What the extractor cannot map yet

See [reports/unmapped.md](reports/unmapped.md) (generated, lists every case). Summary for the 10 components:

| Kind | Count | Why |
| --- | ---: | --- |
| `opaque-object` | 21 | `loaderProps`, `labelProps`, `comboboxProps`, ... are large interfaces that extend Mantine/DOM props. Left as free-form objects. |
| `callback` | 10 | `onChange`, `renderOption`, `filter`, `inputContainer`. A spec can name an action but cannot carry code. |
| `template-literal` | 2 | `autoComplete`. Treated as an open string with the known values listed. |

Not covered by the report because they are decisions or limits of v1, not failures:

- **Compound components.** `Table.Thead`, `Table.Tr`, `Card.Section`, `Button.Group` are static members, not
  props. Only `Table`'s `data` prop is modelled.
- **Polymorphism.** The `component` / `renderRoot` props are not modelled.
- **Style props** (`p="md"`, `w="100%"`) are left out. They are the likely first addition once the layout
  model is settled.
- **Enums swallowed by upstream types.** When Mantine's type includes a plain `string`, TypeScript collapses
  the literals, so e.g. `Title.size` comes out as `string | number` with no suggestions.
- **Mantine's runtime theme.** Values like `color: "brand"` depend on the theme. The schema accepts any string.

## Repository layout

```
src/extract/
  config.ts          components, policies and allowlists
  extract.ts         TypeScript program, prop collection, schema assembly
  typeToSchema.ts    TypeScript type -> JSON Schema
  run.ts             npm run extract
  compare.ts         npm run compare
  check.ts           npm run check
schemas/hand/        hand-written reference schema (Button)
schemas/generated/   one <Component>.props.schema.json per component
reports/             unmapped.md / unmapped.json
```

## Credit and licenses

Component names, prop names, descriptions and defaults in `schemas/generated/` are derived from the type
declarations and JSDoc of [Mantine](https://github.com/mantinedev/mantine) `@mantine/core` 9.9.0 by Vitaly
Rtishchev and contributors, which is released under the **MIT License**. The license text is in
[THIRD_PARTY_LICENSES/mantine-LICENSE](THIRD_PARTY_LICENSES/mantine-LICENSE). This project is not affiliated
with or endorsed by Mantine.
