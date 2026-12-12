# 29. The builder's panels use shadcn/ui on Tailwind

Status: accepted · Date: 2026-12-12

## Context

Since ADR 28 the canvas renders in its own iframe, so the builder's panels and the design system no longer share
CSS. The panels still use Mantine, which is also the v1 design system on the canvas. The user wants the
panels on shadcn/ui for two reasons: restyling through a small set of tokens, and its ready-made pieces
(command menu, dialogs, resizable panels, sheets) for later builder features. The new look, "Drafting table
with a little neo-brutalism", was chosen and tuned by the user; it is recorded as the direction contract in
`apps/builder/.impeccable/surfaces/src-main-tsx.md`.

## Decision

**V2 step 2 rebuilds the builder's panels with shadcn/ui components on Tailwind CSS v4, in the new look.
Mantine stays only where the design system is rendered: inside the canvas frame and on the live view page.**

- **shadcn/ui as owned source.** Components are added with the shadcn CLI (pinned version, run once per
  component) into `apps/builder/src/ui/`, then belong to us: they follow AGENTS.md and are edited freely. Only
  the pieces the panels use today come in: button, input, textarea, select, command and popover (the
  searchable Open field), dropdown menu (Export), toggle group (segmented controls), switch, tooltip, scroll
  area, separator, alert, kbd.
- **Icons stay Tabler.** Copied components that import `lucide-react` are switched to `@tabler/icons-react`, so
  there is one icon set and no new icon dependency.
- **The look is tokens.** A `theme.css` defines shadcn's CSS variables (`--background`, `--primary`, `--ring`
  and the rest) plus a few of our own (`--highlight` for the yellow, `--ink`, `--desk`, `--hard-shadow`) with
  the values from the direction contract. Tailwind v4 reads them through `@theme`. Changing a colour later is
  a one-line change.
- **Fonts are self-hosted** with `@fontsource/ibm-plex-sans` and `@fontsource/ibm-plex-mono`, imported in the
  panels only, so the builder makes no requests to font services.
- **Tailwind stays out of the canvas.** Tailwind's CSS (including its reset) loads in the parent document only.
  The frame keeps getting Mantine's CSS and `canvas.css` through `?inline` imports, as today. The canvas chrome
  (outline, name tab, region outlines, bare-node overlay) is restyled in `canvas.css` with plain CSS
  variables written into the frame, not Tailwind classes.
- **Mantine leaves the parent document.** `main.tsx` stops importing Mantine's styles and provider for the
  panels. `MantineProvider` remains inside `CanvasFrame` and on `/view/<name>`. The boundaries test keeps
  checking that the builder names Mantine only through `adapter-mantine` and those two places.
- **Behaviour and names don't change.** Every control keeps its accessible name and keyboard support. Where a
  Radix control has a different role than the Mantine one (for example Select becomes a button and listbox),
  tests change their queries, never their assertions.
- **Generated prop controls (ADR 18) keep their rules**: which control a prop gets is unchanged; only the
  component behind it changes.
- **Dependencies** (exact versions, each past pnpm's minimum release age; the newest releases of several are only
  days old, so older patch versions are chosen): `tailwindcss` and `@tailwindcss/vite` 4.3.x, `radix-ui`,
  `class-variance-authority` 0.7.1, `clsx` 2.1.1, `tailwind-merge` 3.7.x, `cmdk` 1.1.1, and the two
  `@fontsource` packages. `@mantine/core` stays for the canvas.

## Plan

1. Tailwind, `theme.css`, fonts and the shadcn setup, with one panel (the issues dock) moved as the pattern.
2. The other panels one by one: toolbar and canvas bar, component list, props panel and prop controls, error
   fallbacks. Tests stay green after each.
3. Canvas chrome in `canvas.css`: ink outline, yellow name tab with its hard shadow, dashed grey regions,
   the page's thin ink frame on the dot-grid desk.
4. Finish review against the direction contract, then DESIGN.md (`apps/builder`) rewritten for the new look.

## Consequences

- The panels can be restyled through tokens, and shadcn's command menu, dialog, sheet and resizable panels
  are available for later features.
- The builder has more dependencies (Tailwind, Radix, cmdk and helpers), all limited to the builder app.
- About 30 copied component files become ours to maintain; upgrades come from re-running the shadcn CLI and
  reviewing the diff, not from bumping one package.
- The canvas and the live view are unaffected.

## Alternatives considered

- **Keep Mantine for the panels and restyle it** (the Graphite approach). It works, but the user wants
  shadcn's tokens and building blocks, and Mantine's theme is shared with the canvas design system.
- **Tailwind without shadcn.** Gives tokens but not the accessible building blocks (menus, comboboxes,
  dialogs) we would then have to write ourselves.
- **Another component kit (Radix Themes, Ark UI, React Aria).** Each brings its own styling model; shadcn's
  copy-in model fits "own the panels' code" best and is what the user asked for.
- **Dark mode now.** Deferred by the user; the token setup leaves room for it.
