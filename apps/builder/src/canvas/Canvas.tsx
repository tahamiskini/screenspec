import type { SlotDef } from '@screen-builder/catalog';
import { isNode, LAYOUTS, type SlotItem, type Spec, type SpecNode } from '@screen-builder/spec';
import {
  createContext,
  createElement,
  type MouseEvent,
  memo,
  type ReactNode,
  useContext,
} from 'react';
import { catalog, componentMap } from '../catalog.ts';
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
  readonly onSelectNode: (id: string) => void;
  readonly onSelectRegion: (name: string) => void;
}

const EditingContext = createContext<CanvasEditing | null>(null);

/** Renders a spec with the real components, inside its layout grid. */
export function Canvas({ spec, editing }: { spec: Spec; editing?: CanvasEditing }) {
  const layout = LAYOUTS[spec.layout];
  const regions = layout?.regions ?? Object.keys(spec.regions);
  const content = (
    <div
      className="canvas"
      style={{
        gridTemplateAreas: layout?.areas ?? regions.map((region) => `"${region}"`).join(' '),
        gridTemplateColumns: layout?.columns ?? 'minmax(0, 1fr)',
      }}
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
  if (editing && node.id && componentMap.components[node.component]?.bare) {
    return <BareNode node={node} id={node.id} />;
  }
  const content = renderComponent(node, editing !== null);
  if (!editing || !node.id) {
    return content;
  }
  return <EditableNode node={node} id={node.id} content={content} />;
});

/**
 * A node whose parent only allows certain elements inside it (a table row in a table body), so it can't
 * have the wrapper. The selection handlers and markers go on the component itself.
 */
function BareNode({ node, id }: { node: SpecNode; id: string }) {
  const editing = useEditing();
  const selected = editing.useNodeSelected(id);
  const issues = editing.useIssueCount(id);
  return renderComponent(node, true, {
    className: 'node-bare',
    'data-selected': selected || undefined,
    'data-issues': issues > 0 || undefined,
    title:
      issues > 0
        ? `${node.component} · ${id} · ${issues} issue${issues === 1 ? '' : 's'}`
        : undefined,
    onClick: (event: MouseEvent) => {
      event.stopPropagation();
      editing.onSelectNode(id);
    },
  });
}

function EditableNode({ node, id, content }: { node: SpecNode; id: string; content: ReactNode }) {
  const editing = useEditing();
  const selected = editing.useNodeSelected(id);
  const issues = editing.useIssueCount(id);
  const entry = componentMap.components[node.component];
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: canvas selection; the props panel is the accessible editor
    // biome-ignore lint/a11y/useKeyWithClickEvents: same as above
    <div
      className="node"
      data-selected={selected || undefined}
      data-inline={entry?.inline || undefined}
      data-unknown={entry ? undefined : true}
      onClick={(event) => {
        event.stopPropagation();
        editing.onSelectNode(id);
      }}
      // Tabbing into a real component (a button, an input) selects it, so the canvas works without a mouse.
      onFocusCapture={(event) => {
        event.stopPropagation();
        editing.onSelectNode(id);
      }}
    >
      {content}
      {selected && (
        <>
          <span className="lockup-tab">
            {node.component} · {id}
          </span>
          <span className="quoin quoin-tl" />
          <span className="quoin quoin-tr" />
          <span className="quoin quoin-bl" />
          <span className="quoin quoin-br" />
        </>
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
  // A hint paragraph can't go inside a table or its parts
  const hint = editing && !entry.bare && !def.containment?.children;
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

function renderSlot(node: SpecNode, name: string, slot: SlotDef, hint: boolean): ReactNode {
  const items = node.slots?.[name] ?? [];
  if (items.length === 0) {
    const holdsComponents = slot.accepts !== 'text' && slot.multiple && name === 'children';
    return hint && holdsComponents ? (
      <p className="empty-hint">Empty {node.component}. Select it, then pick a component.</p>
    ) : undefined;
  }
  const rendered = renderItems(items);
  return rendered.length === 1 ? rendered[0] : rendered;
}
