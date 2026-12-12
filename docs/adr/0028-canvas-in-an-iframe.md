# 28. The canvas renders in an iframe, with device widths

Status: accepted · Date: 2026-12-12

## Context

In v1 the builder's panels and the canvas share one document (DESIGN.md §10). That works only because both
use Mantine. Two planned v2 steps break it:

- The builder's own panels move to shadcn/ui and Tailwind (a later ADR). Tailwind's reset and Mantine's
  global styles would then restyle each other.
- A second design system on the canvas (ADR 27) brings its own global CSS.

A shared document also can't show a screen at a phone or tablet width: media queries and Mantine's
breakpoints follow the browser window, not the canvas.

## Decision

**V2 step 1 moves the canvas into a same-origin iframe and adds a device-width switch. The panels stay on
Mantine with the Graphite look. Step 2, shadcn for the panels, is a separate ADR.**

- **One React tree, rendered into the frame through a portal.** The editor creates an empty iframe and renders
  the canvas into its `body` with `createPortal`. The Zustand store, contexts, TanStack Query and the error
  boundaries stay shared, so the commands and undo are unchanged. A second app in the frame talking over
  `postMessage` was rejected: it would duplicate the store and turn every interaction into a message
  protocol, for isolation we don't need on our own origin.
- **The design system's styles load only inside the frame.** The canvas's `MantineProvider` targets the
  frame's document: its CSS goes into the frame's `head`, CSS variables go on the frame's root, and Mantine
  portals (Select, Menu and Popover dropdowns on the canvas) target the frame's `body`. Mantine also stays
  in the parent document for the panels until step 2.
- **Drag and drop crosses the frame boundary.**
  - _Measuring._ ADR 25 already measures canvas boxes ourselves; boxes from the frame get offset by the
    iframe's position (and scale) before `dropTarget` sees them. The drop line and drag ghost stay in the
    parent document.
  - _Pointer events._ The parent stops receiving pointer moves once the pointer is over the frame. While a
    drag runs, a transparent shield covers the frame in the parent document, so the whole drag happens in
    one document. Drags that start inside the frame (canvas nodes, table parts) start from the frame's
    pointer-down, then continue on the shield.
  - _Clicks._ Selection, hover and the name tab stay inside the frame. They are drawn by the canvas, which
    now renders there.
- **Keyboard shortcuts work from both documents.** The undo, redo, delete and move shortcuts listen on the
  frame's window too, so they work while focus is in the canvas.
- **Device widths are a view setting, not part of the spec.**
  - The switch offers phone (375px), tablet (768px), desktop (1280px) and fit (the canvas well's width).
  - A frame wider than the well is scaled down with a CSS transform. Pointer maths divides by that scale.
  - The choice is kept in `localStorage`, not in the saved screen.
  - The live view stays a plain page; a phone-sized browser window already shows it at that width.
- **Tests.**
  - Integration tests query inside the frame through a small `canvasQueries()` helper around `within`, since
    jsdom supports same-origin frames.
  - The Playwright smoke test uses `frameLocator` and adds one drag at phone width.
  - Pure modules (`drop-target.ts` and the new offset and scale maths) get table-driven tests.

## Plan

1. **Spike, at most one day, thrown away after.** It proves three things inside the frame: a drag from the
   list into the frame, a drag inside the frame, and a Select dropdown opening there. If the spike fails,
   stop and reconsider (see Alternatives).
2. Build it behind the existing canvas API (`Canvas` keeps its props), then the device-width switch.
3. Update DESIGN.md §10 ("Isolation") and ADR 25's notes on dragging across the frame.

## Spike result (2026-12-12)

The spike passed: all three proofs, plus selection and undo, held in 8 of 8 Playwright runs with no
console errors. What the real build needs, from the spike:

- **Mantine in the frame.**
  - `MantineProvider` takes `getRootElement` aimed at the frame's root.
  - `theme.components.Portal` defaults `target` to the frame's `body`. Without it, Mantine's `Portal` uses the
    global `document`.
  - The frame gets its own no-op color scheme manager.
- **Drag sources inside the frame.** dnd-kit's pointer sensor listens on the frame's document, so pointer
  coordinates are frame-relative. The drag's start point and the `DragOverlay` both get the frame offset (a
  pure function, tested).
- **Shortcuts.** Mantine's `useHotkeys` listens on the parent only. The frame's document needs the same
  undo, redo, delete and Escape handling, ignoring inputs.
- **Styles.** Import the canvas CSS with `?inline` and write it into the frame. Copying the parent's style
  tags works but misses changes made during development.
- **The shield** isn't needed in Chromium; it is kept for Firefox and Safari.
- **Still to cover in the real build:**
  - autoscroll and scrolling inside the frame;
  - the frame's height following its content;
  - table parts (`BareOverlay`);
  - the drag cursors over the frame;
  - the scale factor;
  - Menu, Popover and Tooltip on the canvas.
- **Tests.**
  - 12 integration tests in `Editor.test.tsx` and the smoke test need their canvas queries moved inside the
    frame; jsdom handles `within(frame.contentDocument.body)`.
  - jsdom never fires `load` for `srcdoc`, so the frame is set up from its ref instead.

Estimated size: about 10 files, 1 to 2 days with the width switch and tests.

## Consequences

- The panels and canvas no longer share CSS, so step 2 and ADR 27 can each bring their own global styles.
- Responsive screens can be checked in the builder.
- The canvas, the drag code and the tests become harder: coordinates cross two documents, there is a
  scale factor, and keyboard handlers listen in two windows. These are covered by pure functions and the
  smoke test.
- Exports, the MCP server and the spec format don't change.

## Alternatives considered

- **Keep one document and scope Tailwind** (load it without its reset, in a cascade layer, under a class).
  This is less work now, but Mantine's own global styles still reach the panels. It gives no real device
  widths, and every new design system needs its own scoping work. It's still the fallback if the spike
  fails.
- **Shadow DOM.** It isolates CSS, but Mantine's portals and its global styles assume a document, and
  media queries still follow the window.
- **A separate app in the frame over `postMessage`.** This is how hosted site builders do it. It's
  unnecessary here: the frame is same-origin and the builder is the only page talking to it.
