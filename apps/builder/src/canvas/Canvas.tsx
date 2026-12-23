import { type ComponentDef, isInline, type SlotDef } from '@screen-builder/catalog';
import {
  componentLabel,
  findNode,
  isNode,
  LAYOUTS,
  regionSpacing,
  type SlotItem,
  type Spec,
  type SpecNode,
} from '@screen-builder/spec';
import { IconGripVertical } from '@tabler/icons-react';
import {
  type CSSProperties,
  createContext,
  createElement,
  type HTMLAttributes,
  type MouseEvent,
  memo,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useDesignSystem } from '../design-system-context.tsx';
import type { LoadedDesignSystem } from '../design-system-source.ts';
import type { E2eId } from '../e2e-ids.ts';
import { NodeErrorBoundary } from './NodeErrorBoundary.tsx';

/** How a region looks while editing: the one being added to, quieted behind a selection, or normal. */
export type RegionState = 'selected' | 'quiet' | 'normal';

/**
 * How the canvas reacts to clicks. Absent in the read-only live view. Must keep the same identity across
 * renders, so memoized nodes don't all re-render on every edit. The `use*` members are hooks.
 */
export interface CanvasEditing {
  readonly useNodeSelected: (id: string) => boolean;
  readonly useRegionState: (name: string) => RegionState;
  readonly useIssueCount: (id: string) => number;
  readonly useSelectedNodeId: () => string | null;
  readonly useIssueCounts: () => ReadonlyMap<string, number>;
  readonly useNodeDrag: (id: string) => NodeDrag;
  readonly onSelectNode: (id: string) => void;
  readonly onSelectRegion: (name: string) => void;
}

/**
 * What a node needs to be dragged, from the editor's drag and drop (the canvas itself doesn't know the
 * library). A press anywhere on the node starts a pointer drag; the handle starts a keyboard one.
 */
export interface NodeDrag {
  readonly setNodeRef: (element: HTMLElement | null) => void;
  readonly setHandleRef: (element: HTMLElement | null) => void;
  /** Spread on the node's element. */
  readonly bodyProps: HTMLAttributes<HTMLElement>;
  /** Spread on the move handle. */
  readonly handleProps: HTMLAttributes<HTMLElement>;
  readonly dragging: boolean;
}

const EditingContext = createContext<CanvasEditing | null>(null);

/** Renders a spec with the real components, inside its layout grid. */
export function Canvas({ spec, editing }: { spec: Spec; editing?: CanvasEditing }) {
  const layout = LAYOUTS[spec.layout];
  const regions = layout?.regions ?? Object.keys(spec.regions);
  const { gap, padding } = regionSpacing(spec.layout);
  const content = (
    <div
      className="canvas"
      style={
        {
          gridTemplateAreas: layout?.areas ?? regions.map((region) => `"${region}"`).join(' '),
          gridTemplateColumns: layout?.columns ?? 'minmax(0, 1fr)',
          '--region-gap': `${gap}px`,
          '--region-padding': `${padding}px`,
        } as CSSProperties
      }
    >
      {regions.map((region) =>
        editing ? (
          <EditableRegion key={region} name={region} items={spec.regions[region] ?? []} />
        ) : (
          <section key={region} className="region" style={{ gridArea: region }}>
            {renderItems(spec.regions[region] ?? [])}
          </section>
        ),
      )}
      {editing && <BareOverlay spec={spec} />}
    </div>
  );
  return editing ? (
    <EditingContext.Provider value={editing}>{content}</EditingContext.Provider>
  ) : (
    content
  );
}

function EditableRegion({ name, items }: { name: string; items: readonly SlotItem[] }) {
  const editing = useEditing();
  const state = editing.useRegionState(name);
  return (
    <section
      className="region region-editing"
      data-state={state}
      data-dnd-region={name}
      style={{ gridArea: name }}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: a region is selectable from the keyboard, like a node
      tabIndex={0}
      aria-label={`Region ${name}`}
      onClick={() => editing.onSelectRegion(name)}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          editing.onSelectRegion(name);
        }
      }}
    >
      <span className="region-label">{name}</span>
      {items.length === 0 ? (
        <p className="empty-hint">Empty {name}. Select it, then pick a component on the left.</p>
      ) : (
        renderItems(items)
      )}
    </section>
  );
}

function renderItems(items: readonly SlotItem[]): ReactNode[] {
  return items.map((item, index) =>
    isNode(item) ? <CanvasNode key={item.id ?? index} node={item} /> : item,
  );
}

function useEditing(): CanvasEditing {
  const editing = useContext(EditingContext);
  if (!editing) {
    throw new Error('Editable canvas parts need <Canvas editing>');
  }
  return editing;
}

/** Memoized on the node object: thanks to structural sharing, only edited nodes re-render. */
const CanvasNode = memo(function CanvasNode({ node }: { node: SpecNode }) {
  const editing = useContext(EditingContext);
  const designSystem = useDesignSystem();
  if (editing && node.id && designSystem.componentMap.components[node.component]?.bare) {
    return <BareNode node={node} id={node.id} />;
  }
  const content = renderComponent(designSystem, node, editing !== null);
  if (!editing) {
    // The read-only view needs the same box as the editing wrapper, or block components shrink to fit.
    const entry = designSystem.componentMap.components[node.component];
    return entry?.bare ? (
      content
    ) : (
      <div
        ref={takeMinWidth}
        className="node-static"
        data-inline={isInline(entry?.inline, node.props) || undefined}
      >
        {content}
      </div>
    );
  }
  if (!node.id) {
    return content;
  }
  return <EditableNode node={node} id={node.id} content={content} />;
});

/**
 * A wrapper takes on its component's `min-width`. In the exported code the component itself is the flex item,
 * and a `min-width` it sets (a button's 64px) lets a crowded row shrink it below its content; a wrapper
 * without it would stop at the content's width, and the row would differ from the export.
 */
function takeMinWidth(wrapper: HTMLElement | null) {
  const child = wrapper?.firstElementChild;
  const view = wrapper?.ownerDocument.defaultView;
  if (!wrapper || !child || !view) return;
  const { minWidth } = view.getComputedStyle(child);
  wrapper.style.minWidth = /^[1-9][\d.]*px$/.test(minWidth) ? minWidth : '';
}

/**
 * A node whose parent only allows certain elements inside it (a table row in a table body), so it can't
 * have the wrapper. The selection handlers and markers go on the component itself.
 */
function BareNode({ node, id }: { node: SpecNode; id: string }) {
  const editing = useEditing();
  const designSystem = useDesignSystem();
  const selected = editing.useNodeSelected(id);
  const issues = editing.useIssueCount(id);
  const drag = editing.useNodeDrag(id);
  return renderComponent(designSystem, node, true, {
    ...drag.bodyProps,
    ref: drag.setNodeRef,
    className: 'node-bare',
    'data-e2e': `node:${node.component}` satisfies E2eId,
    'data-node-id': id,
    'data-dnd-node': id,
    'data-dragging': drag.dragging || undefined,
    'data-selected': selected || undefined,
    'data-issues': issues > 0 || undefined,
    title:
      issues > 0
        ? `${componentLabel(node.component)} · ${id} · ${issues} issue${issues === 1 ? '' : 's'}`
        : undefined,
    onClick: (event: MouseEvent) => {
      event.stopPropagation();
      editing.onSelectNode(id);
    },
  });
}

/** A selected or flagged bare node, with its box relative to the canvas. */
interface BareMark {
  readonly id: string;
  readonly component: string;
  readonly selected: boolean;
  readonly issues: number;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * The tab, corner marks and issue stamp for bare nodes (table parts), which can't hold them. One layer
 * over the canvas draws them from each element's measured box, so they look like the ones on wrapped
 * nodes. The effect measures the DOM, which render can't; it re-measures on every spec, selection or
 * issue change and when the canvas or a marked element resizes or scrolls.
 */
function BareOverlay({ spec }: { spec: Spec }) {
  const editing = useEditing();
  const selectedId = editing.useSelectedNodeId();
  const issueCounts = editing.useIssueCounts();
  const layer = useRef<HTMLDivElement>(null);
  const [marks, setMarks] = useState<readonly BareMark[]>([]);

  // spec is read for component names, and a change to it also moves the elements
  useLayoutEffect(() => {
    const element = layer.current;
    const canvas = element?.parentElement;
    if (!element || !canvas) return;
    const measure = () => {
      const origin = element.getBoundingClientRect();
      const next: BareMark[] = [];
      const targets: Element[] = [];
      for (const target of canvas.querySelectorAll('[data-node-id]')) {
        const id = target.getAttribute('data-node-id') ?? '';
        const issues = issueCounts.get(id) ?? 0;
        const selected = id === selectedId;
        if (!selected && issues === 0) continue;
        const box = target.getBoundingClientRect();
        targets.push(target);
        next.push({
          id,
          component: findNode(spec, id)?.node.component ?? '',
          selected,
          issues,
          left: box.left - origin.left,
          top: box.top - origin.top,
          width: box.width,
          height: box.height,
        });
      }
      setMarks((previous) => (sameMarks(previous, next) ? previous : next));
      return targets;
    };
    // The canvas may be in a frame, whose window has its own ResizeObserver and resize events.
    const view = element.ownerDocument.defaultView ?? window;
    const observer = view.ResizeObserver ? new view.ResizeObserver(measure) : null;
    observer?.observe(canvas);
    for (const target of measure()) observer?.observe(target);
    view.addEventListener('resize', measure);
    canvas.addEventListener('scroll', measure, true);
    return () => {
      observer?.disconnect();
      view.removeEventListener('resize', measure);
      canvas.removeEventListener('scroll', measure, true);
    };
  }, [spec, selectedId, issueCounts]);

  return (
    <div ref={layer} className="bare-overlay" aria-hidden="true">
      {marks.map((mark) => (
        <div
          key={mark.id}
          className="bare-mark"
          style={{ left: mark.left, top: mark.top, width: mark.width, height: mark.height }}
        >
          {mark.selected && (
            <span className="name-tab">
              {componentLabel(mark.component)} · {mark.id}
            </span>
          )}
          {mark.issues > 0 && (
            <span
              className="issue-stamp"
              title={`${mark.issues} issue${mark.issues === 1 ? '' : 's'}`}
            >
              {mark.issues}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

function sameMarks(a: readonly BareMark[], b: readonly BareMark[]): boolean {
  return (
    a.length === b.length &&
    a.every((mark, index) => {
      const other = b[index];
      return (
        other !== undefined &&
        mark.id === other.id &&
        mark.component === other.component &&
        mark.selected === other.selected &&
        mark.issues === other.issues &&
        mark.left === other.left &&
        mark.top === other.top &&
        mark.width === other.width &&
        mark.height === other.height
      );
    })
  );
}

function EditableNode({ node, id, content }: { node: SpecNode; id: string; content: ReactNode }) {
  const editing = useEditing();
  const selected = editing.useNodeSelected(id);
  const issues = editing.useIssueCount(id);
  const entry = useDesignSystem().componentMap.components[node.component];
  const drag = editing.useNodeDrag(id);
  const wrapper = useRef<HTMLDivElement | null>(null);
  const { setNodeRef } = drag;
  // useCallback for identity: React detaches and re-attaches a ref whose function changes
  const setRefs = useCallback(
    (element: HTMLDivElement | null) => {
      wrapper.current = element;
      setNodeRef(element);
    },
    [setNodeRef],
  );
  // Effect: reads the drawn component's style, which a change of its props may change
  useLayoutEffect(() => takeMinWidth(wrapper.current));
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: canvas selection; the props panel is the accessible editor
    // biome-ignore lint/a11y/useKeyWithClickEvents: same as above
    <div
      {...drag.bodyProps}
      ref={setRefs}
      className="node"
      data-e2e={`node:${node.component}`}
      data-dnd-node={id}
      data-dragging={drag.dragging || undefined}
      data-selected={selected || undefined}
      data-inline={isInline(entry?.inline, node.props) || undefined}
      data-unknown={entry ? undefined : true}
      onClick={(event) => {
        event.stopPropagation();
        editing.onSelectNode(id);
      }}
      // Tabbing into a real component (a button, an input) selects it, so the canvas works without a mouse.
      // Bubbling, not capturing, so the innermost node wins over the ones around it.
      onFocus={(event) => {
        event.stopPropagation();
        editing.onSelectNode(id);
      }}
    >
      {content}
      {selected && (
        <span className="name-tab">
          {componentLabel(node.component)} · {id}
          <button
            type="button"
            className="drag-handle"
            ref={drag.setHandleRef}
            aria-label={`Move ${componentLabel(node.component)} ${id}`}
            aria-roledescription="draggable"
            {...drag.handleProps}
          >
            <IconGripVertical size={12} stroke={2} aria-hidden />
          </button>
        </span>
      )}
      {issues > 0 && (
        <span className="issue-stamp" title={`${issues} issue${issues === 1 ? '' : 's'}`}>
          {issues}
        </span>
      )}
    </div>
  );
}

function renderComponent(
  { catalog, componentMap }: LoadedDesignSystem,
  node: SpecNode,
  editing: boolean,
  extra: Record<string, unknown> = {},
): ReactNode {
  const entry = componentMap.components[node.component];
  const def = catalog.components[node.component];
  if (!entry || !def) {
    return <div className="node-error">Unknown component “{node.component}”</div>;
  }
  const props: Record<string, unknown> = { ...node.props, ...extra };
  // A hint paragraph can't go inside a table or its parts. It is content like any other, so a component
  // that already shows something is left alone: a banner with a title would offer to expand
  const hint = editing && !entry.bare && !def.containment?.children && !showsSomething(node, def);
  let children: ReactNode;
  for (const [name, slot] of Object.entries(def.slots)) {
    const rendered = renderSlot(node, name, slot, hint);
    if (name === 'children') {
      children = rendered;
    } else if (rendered !== undefined) {
      props[name] = rendered;
    }
  }
  return (
    <NodeErrorBoundary name={node.component} resetKey={node}>
      {createElement(entry.render, props, children)}
    </NodeErrorBoundary>
  );
}

/** Whether a node has content of its own: a filled slot, or text in a prop (a button's `label`). */
function showsSomething(node: SpecNode, def: ComponentDef): boolean {
  return (
    Object.values(node.slots ?? {}).some((items) => items.length > 0) ||
    Object.entries(node.props ?? {}).some(
      ([name, value]) => value !== '' && def.props[name]?.type.kind === 'string',
    )
  );
}

function renderSlot(node: SpecNode, name: string, slot: SlotDef, hint: boolean): ReactNode {
  const items = node.slots?.[name] ?? [];
  if (items.length === 0) {
    const holdsComponents = slot.accepts !== 'text' && slot.multiple && name === 'children';
    return hint && holdsComponents ? (
      <p className="empty-hint">
        Empty {componentLabel(node.component)}. Select it, then pick a component.
      </p>
    ) : undefined;
  }
  const rendered = renderItems(items);
  return rendered.length === 1 ? rendered[0] : rendered;
}
