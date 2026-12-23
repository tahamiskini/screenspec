# 25. Drag and drop: dnd-kit core, with our own drop-target logic

Status: accepted · Date: 2026-12-11

## Context

ADR 18 planned drag and drop for M3 on the existing commands. The canvas is a real component tree, not a
list: a drop can land in a region, in a component slot, or between table cells, and what is allowed comes
from the catalog (`placementProblems`). The draggable things are the component list's items, canvas nodes and
table parts that can't have a wrapper element. Keyboard and screen reader users need a way too.

## Decision

- **`@dnd-kit/core` 6.3.1** (not the sortable preset, not `@dnd-kit/react`). It supplies sensors (pointer with
  a 4px activation distance, keyboard), the drag overlay, auto-scroll and the live-region announcements.
  `@dnd-kit/utilities` is not needed.
- **Our own target logic, in a pure module** (`editor/drop-target.ts`). dnd-kit's collision detection finds
  the droppable under a point, but we need a container _and an index_, with fall-back to an outer container
  when the inner one forbids the component. So no droppables are registered. A drag handler measures the
  canvas's boxes from the DOM, and `dropTarget` turns the pointer and those boxes into a target or a reason.
  That keeps the rules in plain data-to-data functions with table-driven tests.
- **Same commands.** A drop calls `addCommandAt` (what a click's `addCommand` also uses) or `moveNode`; one
  command, one undo step.
- **The canvas stays library-free.** The editor hands it a `useNodeDrag` hook in `CanvasEditing`. The live
  view renders the canvas without `editing`, so it has no drag path.
- **Keyboard drag starts from a move handle**, not from the node: nodes contain real inputs where Space
  must type. Click-to-add and the move buttons remain.

- **Since ADR 28 the canvas is in an iframe.** Boxes measured in the frame and the start point of drags that
  begin there are converted to page coordinates (offset by the frame's position, divided by its scale)
  before `dropTarget` sees them. The well's autoscroll is our own, since the well is not a scroll parent of
  anything dnd-kit drags. dnd-kit's auto-scroll is limited to scrollers inside the frame: in the page it
  would only scroll the component list, which a drag leaves.

## Alternatives considered

`@dnd-kit/react` (the newer rewrite, but pre-1.0 at the time and with a different API, so little to learn
from). `@dnd-kit/sortable` (sorts one list, not a tree with rules). `react-dnd` and native HTML drag and drop
(no keyboard support, no touch, and ghost images we can't style). Registering a droppable per container and
using dnd-kit's collision detection (the index would still be ours, and a forbidden inner container could not
fall back to an outer one).

## Consequences

One new dependency in `apps/builder` only. Boxes are read from the DOM on every pointer move (one layout read
per node, no writes); if a large screen makes that slow, measure once per scroll instead. The keyboard cursor
is the dragged item's top left corner, moved 25px per arrow press, so a long move takes many presses; jumping
to the next drop position would be a refinement. Table parts can be dragged by pointer but have no keyboard
handle.
