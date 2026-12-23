# 30. Spacing in screens

Status: accepted · Date: 2026-12-12

## Context

A screen spec has no way to say "put space between these". Browser testing of the shadcn/ui design system
(ADR 27) showed it plainly: a Label and an Input inside a `CardContent` touch, because shadcn leaves spacing
to the user's markup (`className="grid gap-4"`), and the spec has no class names.

Two more facts found while checking:

- **The canvas and the export disagree today.** `canvas.css` gives every region `gap: 12px` and
  `padding: 16px`; the live view uses the same CSS. The TSX export (`export-tsx.ts`) writes
  `<main style={{ gridArea: 'main' }}>` with neither. An agent implementing a screen gets different spacing
  from what the person saw in the builder.
- **No design system offers a layout component in its catalog.** Mantine has `Stack`, `Group` and
  `SimpleGrid`, but the curation doesn't list them; shadcn/ui has none at all (its demos use Tailwind's
  `flex` and `gap` utilities).

Spacing is layout, like regions (ADR 13's layouts are already design-system-neutral data), so the fix belongs
in the spec, not in one adapter.

## Decision

**1. Regions own their spacing, and the export says so.** Each layout gets a `gap` and a `padding` (today's
12px gap and 16px padding move from `canvas.css` into `LAYOUTS`). The canvas, the live view and the TSX export all read
them, so the three match. A screen can't change them yet.

**2. A neutral `Stack` node for spacing inside containers.** The spec gains one built-in component that
belongs to no design system, named with a reserved prefix so it can't collide with a design system's own
`Stack`: `"component": "@stack"`. Its props:

| Prop        | Values                                    | Default   |
| ----------- | ----------------------------------------- | --------- |
| `direction` | `column`, `row`                           | `column`  |
| `gap`       | `none`, `xs`, `sm`, `md`, `lg`, `xl`      | `md`      |
| `align`     | `stretch`, `start`, `center`, `end`       | `stretch` |
| `wrap`      | `true`, `false` (rows only)               | `false`   |
| `justify`   | `start`, `center`, `end`, `between`       | `start`   |
| `grow`      | `true`, `false`: children share the space | `false`   |

The gap scale is fixed and neutral: `xs` 4px, `sm` 8px, `md` 16px, `lg` 24px, `xl` 32px. It has one
`children` slot that accepts anything the container around it accepts (containment checks look through a
`@stack` to its parent).

- **Validator:** knows `@stack` without a catalog entry; its props are checked like any component's.
- **Builder:** `@stack` appears in the component list under a "Layout" category for every design system,
  renders as a `div` with flex and gap on the canvas and in the live view, and is selectable and droppable like
  any container.
- **Export:** each design system writes a stack its own way, from an optional emitter in its component
  map, always at the exact pixel gap: Mantine `<Stack gap={16}>` and `<Group gap={16}>` (Mantine's own
  `xs`–`xl` tokens are different sizes, so numbers keep the scale exact); shadcn/ui
  `<div className="flex flex-col gap-4">` (Tailwind's `gap-1`, `2`, `4`, `6`, `8` match 4–32px exactly).
  A design system without an emitter gets a `div` with an inline style. The Markdown export and MCP describe
  it as "a vertical stack, 16px gap".
- **Spec version:** `specVersion` stays 1; `@stack` is additive, and older specs still validate.

## Alternatives considered

- **A `gap` prop on every container node** (outside `props`, like `id`). Smaller, but it can't express a
  row inside a column, and it attaches layout to components that don't own it (a `CardContent` has no gap in
  its API).
- **Use each design system's own layout components.** Mantine could curate `Stack` and `Group`, but shadcn has
  none, and screens would stop being portable between design systems' ways of spacing.
- **Class names in the spec** (`className: "grid gap-4"`). Ties specs to Tailwind and to one design system's
  conventions; validators can't check it.
- **Leave it to the agent.** Agents would guess spacing, and the accuracy harness would measure guesses.

## Consequences

- The canvas, live view and export agree on region spacing; the export's golden files change (a reviewed
  change: every region gains `display`, `gap` and `padding`).
- One built-in component lives outside every catalog. The validator, builder, exports and MCP each learn the
  reserved `@` prefix once.
- Component maps grow an optional `stack` emitter.

## As built

- The layout `gap` also sits between regions (the canvas grid had it), so the export's grid wrapper writes it
  too; canvas, live view and export match.
- The MCP server may not depend on an adapter (DESIGN.md §4), so `get_screen` with `tsx` writes stacks as a
  `div` with an inline flex style. The CLI, the builder's export and the golden files use each design system's
  own emitter. Without adapter data the CLI and MCP also omit `alignSelf` on inline components placed directly
  in a region. _Changed by the amendment of 2026-12-23._

## Amendment (2026-12-13): `justify` and `grow`

A full dashboard showed that rows need two more props: `justify` places children along the main axis
(`between` pushes header buttons to the far edge), and `grow` makes every child take an equal share of the
space (stat cards, name and email side by side). Both are additive and keep `specVersion` 1. Mantine writes
them as its own props (`justify`, and `grow` on `Group`); shadcn/ui as `justify-*` classes and `*:flex-1
*:min-w-0` on the stack; the inline-style fallback wraps each child in a `div` with `flex: 1`.

## Amendment (2026-12-23): the catalog says how to export

Adding a real library from outside (Astryx) showed that the last point of "As built" was the wrong trade-off.
The code an agent got over MCP stretched every button placed directly in a region to the full width, so a page
built from it failed the visual check (ADR 35) in every design system, while the builder's own export was right.

The two facts the exports need are plain data, so extraction now writes them into the catalog, which the CLI
and the MCP server already read:

- `ComponentDef.inline`: `true`, or `{ "unless": "fullWidth" }` for a component that takes the row when that
  boolean prop is on. The canvas, the builder's export, the CLI and the MCP server share one function (`isInline`).
- `Catalog.stack`: the spacing component from `design-system.json` (its import, gap prop, pixels per unit and
  direction prop).

Both are optional and there is no `irVersion` bump: a catalog without them still gives valid code, as before.
Mantine and shadcn/ui write a stack in ways this data can't express, so over MCP theirs stays a `div` with the
same spacing. A function in a component map (`entries` of a `frame.tsx`) isn't in the catalog either.

The same day, the dry run of ADR 37 found that a growing stack was exported in a way the canvas doesn't draw it: the
`div` around each child let a component that is as wide as its content (MUI's `TextField`) stay narrow. That `div` is
now a one-column grid, as in the canvas, so the child fills its share.

## Resolved questions

1. **Shape:** a neutral `@stack`, not a `gap` on containers.
2. **Gap scale:** fixed pixels, the same in every design system.
3. **Export:** each design system's own idiom where its component map provides one, at the exact pixels.
4. **Regions:** gap and padding stay fixed per layout for now, and the export writes them.
