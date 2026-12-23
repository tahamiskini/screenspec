import {
  type Announcements,
  DndContext,
  type DragMoveEvent,
  DragOverlay,
  KeyboardSensor,
  type Modifier,
  PointerSensor,
  useDraggable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { componentLabel, findNode, type Spec } from '@screen-builder/spec';
import { type HTMLAttributes, type ReactNode, useEffect, useRef, useState } from 'react';
import type { NodeDrag } from '../canvas/Canvas.tsx';
import { useDesignSystem } from '../design-system-context.tsx';
import type { LoadedDesignSystem } from '../design-system-source.ts';
import { describeContainer } from './describe.ts';
import {
  type Axis,
  type Dragged,
  type DropGeometry,
  type DropTarget,
  draggedComponent,
  dropCommand,
  dropTarget,
  movedIndex,
  type Point,
  type Rect,
} from './drop-target.ts';
import { useEditor, useEditorStore } from './EditorContext.tsx';
import type { EditorStore } from './editor-store.ts';
import { type FrameHandle, useFrame } from './frame-context.tsx';
import {
  edgeScrollSpeed,
  type FrameBox,
  frameBox,
  ghostTranslation,
  pointToPage,
  rectToPage,
} from './frame-geometry.ts';

/** The pointer must move this far before a press becomes a drag, so a plain click still selects. */
const DRAG_DISTANCE = 4;

/** Within this many pixels of the well's top or bottom edge, a drag scrolls it. */
const SCROLL_ZONE = 64;

/** The most the well scrolls in one animation frame. */
const SCROLL_STEP = 18;

/**
 * dnd-kit scrolls the dragged item's scroll parents near their edges. In the page that is the component
 * list, which a drag only ever leaves, so only scrollers inside the canvas frame may scroll. Defined here
 * because dnd-kit restarts its scrolling when the function changes.
 */
const AUTO_SCROLL = {
  canScroll: (element: Element) => element.ownerDocument !== document,
};

/** What is being dragged and where a drop would land right now. */
interface Hover {
  readonly dragged: Dragged;
  readonly target: DropTarget | undefined;
}

/**
 * Drag and drop for the editor (DESIGN.md §10). It changes how a command is chosen, not what the
 * commands do: a drop runs the same `addNode` or `moveNode` a click or the move buttons would.
 * Where the item would land is worked out by the pure `dropTarget` from the pointer and the boxes
 * measured from the DOM; this component only reads the DOM, shows the result and runs the command.
 * The read-only live view never renders it.
 */
export function DragAndDrop({ children }: { children: ReactNode }) {
  const store = useEditorStore();
  const frame = useFrame();
  const designSystem = useDesignSystem();
  const [hover, setHover] = useState<Hover | null>(null);
  // What the screen reader hears. Written by the drag handlers, which dnd-kit runs just before it asks
  // for the announcement of the same event.
  const hoverRef = useRef<Hover | null>(null);
  const outcome = useRef('');
  const lastPoint = useRef<Point | undefined>(undefined);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: DRAG_DISTANCE } }),
    useSensor(KeyboardSensor),
  );

  function follow(event: DragEvent): Hover | null {
    const dragged = draggedOf(event);
    if (!dragged) return null;
    const point = pointerOf(event, frame);
    lastPoint.current = point;
    const next = {
      dragged,
      target: point ? targetAt(store, designSystem, dragged, point, frame) : undefined,
    };
    hoverRef.current = next;
    setHover(next);
    return next;
  }

  function finish() {
    hoverRef.current = null;
    lastPoint.current = undefined;
    setHover(null);
  }

  function drop(event: DragEvent) {
    const next = follow(event);
    finish();
    if (!next) return;
    const { dragged, target } = next;
    const { spec, run, select } = store.getState();
    const name = draggedLabel(spec, dragged) ?? 'Item';
    if (!target?.valid) {
      const verb = dragged.kind === 'new' ? 'added' : 'moved';
      outcome.current = `${name} was not ${verb}. ${target?.reason ?? 'It was not over the screen.'}`;
      return;
    }
    const command = dropCommand(spec, designSystem, dragged, target);
    if (!command) {
      outcome.current = `${name} stays where it was.`;
      return;
    }
    const verb = dragged.kind === 'new' ? 'Added' : 'Moved';
    outcome.current = `${verb} ${name} into ${placeWords(store, dragged, target)}.`;
    run(command);
    if (dragged.kind === 'move') select({ kind: 'node', id: dragged.nodeId });
  }

  const dragging = hover !== null;
  // Effects: the DOM outside React (scroll events, animation frames, the cursor classes on the bodies).
  useEffect(() => {
    if (!dragging) return;
    // Scrolling moves the content under a still pointer, so the target is worked out again.
    const retarget = () => {
      const current = hoverRef.current;
      const point = lastPoint.current;
      if (!current || !point) return;
      const next = {
        dragged: current.dragged,
        target: targetAt(store, designSystem, current.dragged, point, frame),
      };
      hoverRef.current = next;
      setHover(next);
    };
    window.addEventListener('scroll', retarget, true);
    // The canvas frame is as tall as its content, so the well around it is what scrolls. dnd-kit only
    // scrolls the dragged item's own scroll parents, which never include the well.
    const well = frame?.element.closest('[data-canvas-well]');
    let animation = 0;
    const scrollWell = () => {
      const point = lastPoint.current;
      if (well && point) {
        const box = well.getBoundingClientRect();
        if (point.x >= box.left && point.x <= box.right) {
          well.scrollTop += edgeScrollSpeed(point.y, box.top, box.bottom, SCROLL_ZONE, SCROLL_STEP);
        }
      }
      animation = requestAnimationFrame(scrollWell);
    };
    animation = requestAnimationFrame(scrollWell);
    const bodies = bodiesOf(frame);
    for (const body of bodies) body.classList.add('is-dragging');
    return () => {
      window.removeEventListener('scroll', retarget, true);
      cancelAnimationFrame(animation);
      for (const body of bodies) body.classList.remove('is-dragging');
    };
  }, [dragging, store, designSystem, frame]);

  const denied = hover !== null && !hover.target?.valid;
  useEffect(() => {
    const bodies = bodiesOf(frame);
    for (const body of bodies) body.toggleAttribute('data-drop-denied', denied);
    return () => {
      for (const body of bodies) body.removeAttribute('data-drop-denied');
    };
  }, [denied, frame]);

  // The ghost is measured where its source is. A source inside the frame is in the frame's pixels.
  const moveGhost: Modifier = ({ transform, activatorEvent, activeNodeRect }) => {
    if (!frame || !activeNodeRect || !startedInFrame(activatorEvent, frame)) return transform;
    const shift = ghostTranslation(
      transform,
      { x: activeNodeRect.left, y: activeNodeRect.top },
      measureFrame(frame),
    );
    return { ...transform, x: shift.x, y: shift.y };
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) => {
      const name = nameOf(store, active.data.current);
      return `Picked up ${name}. Move it with the arrow keys, drop it with Space, cancel with Escape.`;
    },
    // Nothing is registered as a drop zone (targets come from `dropTarget`), so `over` never changes.
    onDragOver: () => undefined,
    onDragMove: () => hoverWords(store, hoverRef.current),
    onDragEnd: () => outcome.current,
    onDragCancel: ({ active }) => `Cancelled. ${nameOf(store, active.data.current)} was not moved.`,
  };

  return (
    <DndContext
      sensors={sensors}
      autoScroll={AUTO_SCROLL}
      onDragStart={follow}
      onDragMove={follow}
      onDragEnd={drop}
      onDragCancel={finish}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            'To move this component, press Space, then use the arrow keys to choose a place, ' +
            'Space to drop it and Escape to cancel. To add a component without dragging, use its Add button.',
        },
      }}
    >
      {children}
      <DragOverlay dropAnimation={null} modifiers={[moveGhost]}>
        {hover ? <Ghost dragged={hover.dragged} /> : null}
      </DragOverlay>
      {hover?.target && <DropIndicator target={hover.target} />}
    </DndContext>
  );
}

/**
 * What follows the pointer: the component's name. The panels have no design-system CSS (it lives in the
 * canvas frame), so a new component has no live sample here.
 */
function Ghost({ dragged }: { dragged: Dragged }) {
  const spec = useEditor((state) => state.spec);
  const name = draggedLabel(spec, dragged) ?? '';
  return (
    <div className="drag-ghost" data-kind={dragged.kind}>
      <span className="name-tab">
        {name}
        {dragged.kind === 'move' && ` · ${dragged.nodeId}`}
      </span>
    </div>
  );
}

/**
 * The insertion line, or the highlighted empty container, or the "not allowed" state, over the page in
 * viewport coordinates (the target's boxes are measured there).
 */
function DropIndicator({ target }: { target: DropTarget }) {
  const { zone } = target;
  const empty = target.valid && !target.line;
  return (
    <div className="drop-indicator" aria-hidden="true">
      {(!target.valid || empty) && (
        <div className="drop-zone" data-invalid={!target.valid || undefined} style={boxStyle(zone)}>
          {!target.valid && <span className="drop-reason">{target.reason}</span>}
        </div>
      )}
      {target.valid && target.line && <div className="drop-line" style={boxStyle(target.line)} />}
    </div>
  );
}

function boxStyle({ left, top, width, height }: Rect) {
  return { left, top, width, height };
}

/**
 * Drag props for a canvas node (wrapped or bare). A press anywhere on the node starts a pointer drag;
 * only the move handle starts a keyboard one, so Space typed into a field inside the node never does.
 */
export function useNodeDrag(nodeId: string): NodeDrag {
  const dragged: Dragged = { kind: 'move', nodeId };
  const { setNodeRef, setActivatorNodeRef, listeners, isDragging } = useDraggable({
    id: `node:${nodeId}`,
    data: dragged,
  });
  return {
    setNodeRef,
    setHandleRef: setActivatorNodeRef,
    bodyProps: pick(listeners, 'onPointerDown'),
    handleProps: pick(listeners, 'onKeyDown'),
    dragging: isDragging,
  };
}

/** Drag props for a row in the component list: pointer only, as its Add button is the keyboard way. */
export function useComponentDrag(component: string) {
  const dragged: Dragged = { kind: 'new', component };
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: `new:${component}`,
    data: dragged,
  });
  return { setNodeRef, bodyProps: pick(listeners, 'onPointerDown'), dragging: isDragging };
}

function pick(
  listeners: Record<string, unknown> | undefined,
  name: string,
): HTMLAttributes<HTMLElement> {
  return listeners?.[name] ? { [name]: listeners[name] } : {};
}

/** What drag start, move and end events share; the start event has no `delta` yet. */
type DragEvent = Pick<DragMoveEvent, 'active' | 'activatorEvent'> & {
  readonly delta?: DragMoveEvent['delta'];
};

function draggedOf(event: DragEvent): Dragged | undefined {
  const data = event.active.data.current;
  if (data?.kind === 'new' && typeof data.component === 'string') return data as Dragged;
  if (data?.kind === 'move' && typeof data.nodeId === 'string') return data as Dragged;
  return undefined;
}

/**
 * Where the pointer is, in the page's viewport coordinates. A keyboard drag has no pointer, so the
 * dragged item's top left corner (a little inside it) is the cursor: the line shows where its top edge
 * would land. A drag that started inside the canvas frame is measured in the frame's pixels.
 */
function pointerOf(event: DragEvent, frame: FrameHandle | null): Point | undefined {
  const start = event.activatorEvent;
  let point: Point | undefined;
  if (start && 'clientX' in start && 'clientY' in start) {
    const { clientX, clientY } = start as MouseEvent;
    const moved = pointerMovement(event);
    point = { x: clientX + moved.x, y: clientY + moved.y };
  } else {
    const box = event.active.rect.current.translated;
    point = box ? { x: box.left + 8, y: box.top + 8 } : undefined;
  }
  return point && frame && startedInFrame(start, frame)
    ? pointToPage(point, measureFrame(frame))
    : point;
}

/**
 * How far the pointer moved since the press. dnd-kit's `delta` also counts how far the source's scroll
 * parents scrolled, which the pointer did not do. The dragged box moves by the pointer's part alone; it is
 * not measured yet at the very start, when nothing has scrolled either.
 */
function pointerMovement({ active, delta }: DragEvent): Point {
  const { initial, translated } = active.rect.current;
  if (!initial || !translated) return { x: delta?.x ?? 0, y: delta?.y ?? 0 };
  return { x: translated.left - initial.left, y: translated.top - initial.top };
}

/** Whether a drag began inside the canvas frame, so its measurements are in the frame's pixels. */
function startedInFrame(event: Event | null | undefined, frame: FrameHandle): boolean {
  return (event?.target as Node | null)?.ownerDocument === frame.document;
}

function measureFrame({ element }: FrameHandle): FrameBox {
  return frameBox(element.getBoundingClientRect(), element.offsetWidth);
}

/** The bodies that show the drag cursor: the page's, and the canvas frame's. */
function bodiesOf(frame: FrameHandle | null): HTMLElement[] {
  return frame ? [document.body, frame.document.body] : [document.body];
}

function targetAt(
  store: EditorStore,
  { catalog }: LoadedDesignSystem,
  dragged: Dragged,
  point: Point,
  frame: FrameHandle | null,
): DropTarget | undefined {
  return dropTarget(store.getState().spec, catalog, dragged, point, readGeometry(frame));
}

/**
 * The boxes of every canvas node and region, and how each node's siblings flow, in the page's viewport
 * coordinates. The canvas is inside the frame, so they are measured there and converted.
 */
function readGeometry(frame: FrameHandle | null): DropGeometry {
  const nodes = new Map<string, Rect>();
  const flows = new Map<string, Axis>();
  const regions = new Map<string, Rect>();
  if (!frame) return { nodes, regions, flows };
  const box = measureFrame(frame);
  const root = frame.document;
  for (const element of root.querySelectorAll('[data-dnd-node]')) {
    const id = element.getAttribute('data-dnd-node') ?? '';
    nodes.set(id, rectOf(element, box));
    const parent = element.parentElement;
    if (parent && flowsInRow((root.defaultView ?? window).getComputedStyle(parent))) {
      flows.set(id, 'x');
    }
  }
  for (const element of root.querySelectorAll('[data-dnd-region]')) {
    regions.set(element.getAttribute('data-dnd-region') ?? '', rectOf(element, box));
  }
  return { nodes, regions, flows };
}

function rectOf(element: Element, frame: FrameBox): Rect {
  const { left, top, width, height } = element.getBoundingClientRect();
  return rectToPage({ left, top, width, height }, frame);
}

function flowsInRow(style: CSSStyleDeclaration): boolean {
  if (style.display === 'table-row') return true;
  return style.display.includes('flex') && style.flexDirection.startsWith('row');
}

function nameOf(store: EditorStore, data: Record<string, unknown> | undefined): string {
  const dragged = data as Dragged | undefined;
  return (dragged && draggedLabel(store.getState().spec, dragged)) || 'item';
}

/** What the dragged component is called on screen: `@stack` is "Stack". */
function draggedLabel(spec: Spec, dragged: Dragged): string | undefined {
  const component = draggedComponent(spec, dragged);
  return component === undefined ? undefined : componentLabel(component);
}

/** "Button over region main, position 2" for the live announcement while dragging. */
function hoverWords(store: EditorStore, hover: Hover | null): string {
  if (!hover) return '';
  const name = draggedLabel(store.getState().spec, hover.dragged) ?? 'item';
  const { target } = hover;
  if (!target) return `${name} is not over the screen.`;
  if (!target.valid) return `${name} can't go here. ${target.reason}`;
  return `${name} over ${placeWords(store, hover.dragged, target)}.`;
}

/** "region main, position 2": where a valid target puts the item, counted after a move. */
function placeWords(
  store: EditorStore,
  dragged: Dragged,
  target: Extract<DropTarget, { valid: true }>,
): string {
  const { spec } = store.getState();
  const found = dragged.kind === 'move' ? findNode(spec, dragged.nodeId) : undefined;
  const index = found
    ? movedIndex(found.container, found.index, target.container, target.index)
    : target.index;
  return `${describeContainer(spec, target.container)}, position ${index + 1}`;
}
