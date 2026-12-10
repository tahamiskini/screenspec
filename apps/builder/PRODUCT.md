# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

PMs and UX designers who build screens without writing code. They know design tools (Figma, Framer) better
than React, and they hand the saved screen to developers and AI coding agents. The builder is also a
portfolio piece, so people trying it for a few minutes are a real secondary audience.

## Product Purpose

A visual screen builder on top of a real design system (Mantine in v1). People pick components from a
catalog generated from the design system's own types, place them in predefined layouts, set props through
generated controls, and save the screen as a JSON spec. An MCP server then hands that exact spec to AI coding
agents. Success: a designer builds a valid screen alone, and the agent implements it without inventing props.

## Positioning

The canvas renders the real design system's components, and every control comes from the component's real
types, so a screen can only contain what the code can actually build. A validator says what is wrong and how
to fix it, live.

## Operating Context

Desktop browser, local dev server (`pnpm dev`, http://localhost:5180). Screens are files in `screens/`,
reviewed in git. A read-only live view (`/view/<name>`) is used to share a screen.

## Capabilities and Constraints

- Click-to-add into the selected region or component; move up/down; delete; undo/redo with merged typing.
- Three layouts: single column, sidebar, two columns.
- Props panel generated from prop types; props that can't be set in a spec (callbacks) say why.
- Live validation issues with paths, allowed values and "did you mean" suggestions.
- The builder's own UI uses Mantine (confirmed by the user). The canvas renders the design system's
  components; it will move into an iframe when a second design system arrives.
- Not yet: drag and drop (M3), exports in the UI, more than Card, Title and Button.

## Product Principles

1. Instant clarity first: a first-time PM understands select, add, edit, save without help. (Recommended by
   Claude when the user left the priority open.)
2. The canvas is the truth: the builder never makes the design system's components look different from the
   real app.
3. Mistakes are explained, not blocked: drafts save, issues say what to do.
4. The builder recedes; the screen being built is the hero.
