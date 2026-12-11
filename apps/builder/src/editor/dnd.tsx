import {
  type Announcements,
  DndContext,
  type DragMoveEvent,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { findNode } from '@screen-builder/spec';
import { type HTMLAttributes, type ReactNode, useEffect, useRef, useState } from 'react';
import type { NodeDrag } from '../canvas/Canvas.tsx';
import { catalog } from '../catalog.ts';
import { ComponentSample } from '../panels/ComponentSample.tsx';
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

/** The pointer must move this far before a press becomes a drag, so a plain click still selects. */
const DRAG_DISTANCE = 4;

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
    const point = pointerOf(event);
    lastPoint.current = point;
    const next = { dragged, target: point ? targetAt(store, dragged, point) : undefined };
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
    const name = draggedComponent(spec, dragged) ?? 'Item';
    if (!target?.valid) {
      const verb = dragged.kind === 'new' ? 'added' : 'moved';
      outcome.current = `${name} was not ${verb}. ${target?.reason ?? 'It was not over the screen.'}`;
      return;
    }
    const command = dropCommand(spec, catalog, dragged, target);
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
  // Effects: the DOM outside React (document scroll events, the body's cursor).
  useEffect(() => {
    if (!dragging) return;
    // Autoscroll moves the content under a still pointer, so the target is worked out again.
    const retarget = () => {
      const current = hoverRef.current;
      const point = lastPoint.current;
      if (!current || !point) return;
      const next = { dragged: current.dragged, target: targetAt(store, current.dragged, point) };
      hoverRef.current = next;
      setHover(next);
    };
    window.addEventListener('scroll', retarget, true);
    document.body.classList.add('is-dragging');
    return () => {
      window.removeEventListener('scroll', retarget, true);
      document.body.classList.remove('is-dragging');
    };
  }, [dragging, store]);

  const denied = hover !== null && !hover.target?.valid;
  useEffect(() => {
    document.body.toggleAttribute('data-drop-denied', denied);
    return () => document.body.removeAttribute('data-drop-denied');
  }, [denied]);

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
      <DragOverlay dropAnimation={null}>
        {hover ? <Ghost dragged={hover.dragged} /> : null}
      </DragOverlay>
      {hover?.target && <DropIndicator target={hover.target} />}
    </DndContext>
  );
}

/** What follows the pointer: the component's name, and for a new component a sample of it. */
function Ghost({ dragged }: { dragged: Dragged }) {
  const spec = useEditor((state) => state.spec);
  const name = draggedComponent(spec, dragged) ?? '';
  const def = catalog.components[name];
  return (
    <div className="drag-ghost" data-kind={dragged.kind}>
      <span className="lockup-tab">
        {name}
        {dragged.kind === 'move' && ` · ${dragged.nodeId}`}
      </span>
      {dragged.kind === 'new' && def && (
        <span className="compartment-sample" aria-hidden>
          <ComponentSample component={def} />
        </span>
      )}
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

/** Drag props for a compartment in the component list: pointer only, as its Add button is the keyboard way. */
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
 * Where the pointer is, in viewport coordinates. A keyboard drag has no pointer, so the dragged item's
 * top left corner (a little inside it) is the cursor: the line shows where its top edge would land.
 */
function pointerOf(event: DragEvent): Point | undefined {
  const start = event.activatorEvent;
  if (start && 'clientX' in start && 'clientY' in start) {
    const { clientX, clientY } = start as MouseEvent;
    return { x: clientX + (event.delta?.x ?? 0), y: clientY + (event.delta?.y ?? 0) };
  }
  const box = event.active.rect.current.translated;
  return box ? { x: box.left + 8, y: box.top + 8 } : undefined;
}

function targetAt(store: EditorStore, dragged: Dragged, point: Point): DropTarget | undefined {
  return dropTarget(store.getState().spec, catalog, dragged, point, readGeometry(document));
}

/** The boxes of every canvas node and region, and how each node's siblings flow. */
function readGeometry(root: ParentNode): DropGeometry {
  const nodes = new Map<string, Rect>();
  const flows = new Map<string, Axis>();
  for (const element of root.querySelectorAll('[data-dnd-node]')) {
    const id = element.getAttribute('data-dnd-node') ?? '';
    nodes.set(id, rectOf(element));
    const parent = element.parentElement;
    if (parent && flowsInRow(getComputedStyle(parent))) flows.set(id, 'x');
  }
  const regions = new Map<string, Rect>();
  for (const element of root.querySelectorAll('[data-dnd-region]')) {
    regions.set(element.getAttribute('data-dnd-region') ?? '', rectOf(element));
  }
  return { nodes, regions, flows };
}

function rectOf(element: Element): Rect {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { left, top, width, height };
}

function flowsInRow(style: CSSStyleDeclaration): boolean {
  if (style.display === 'table-row') return true;
  return style.display.includes('flex') && style.flexDirection.startsWith('row');
}

function nameOf(store: EditorStore, data: Record<string, unknown> | undefined): string {
  const dragged = data as Dragged | undefined;
  return (dragged && draggedComponent(store.getState().spec, dragged)) || 'item';
}

/** "Button over region main, position 2" for the live announcement while dragging. */
function hoverWords(store: EditorStore, hover: Hover | null): string {
  if (!hover) return '';
  const name = draggedComponent(store.getState().spec, hover.dragged) ?? 'item';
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
