import type { ComponentDef } from '@screen-builder/catalog';
import { useComponentDrag } from '../editor/dnd.tsx';
import { AddsTo, CaseGroup, CaseHeader, CaseRow, CaseSearch } from './case-view.tsx';
import { DesignSystemLabel } from './DesignSystemLabel.tsx';
import { useComponentCase } from './use-component-case.ts';

/** The catalog's components by category, as a compact list: click to add, drag to place. */
export function ComponentCase() {
  const list = useComponentCase();

  return (
    <div className="case flex min-h-0 flex-1 flex-col">
      <CaseHeader
        title="Components"
        note={
          <>
            <DesignSystemLabel name={list.designSystem.name} version={list.designSystem.version} />
            <span className="flex-none tabular-nums">· {list.count}</span>
          </>
        }
      />
      <CaseSearch
        aria-label="Filter components"
        placeholder="Search components"
        value={list.query}
        onChange={(event) => list.setQuery(event.currentTarget.value)}
      />
      <div className="min-h-0 flex-1 overflow-auto px-2 pb-2">
        {list.visible.map(([category, components]) => (
          <CaseGroup key={category} category={category} count={components.length}>
            {components.map((component) => (
              <DraggableRow
                key={component.name}
                component={component}
                problem={list.problemWith(component.name)}
                current={component.name === list.selectedComponent}
                onAdd={() => list.add(component.name)}
              />
            ))}
          </CaseGroup>
        ))}
        {list.visible.length === 0 && (
          <p className="mx-2 my-4 text-[13px] text-muted-foreground">
            No component matches “{list.query}”.
          </p>
        )}
      </div>
      <AddsTo target={list.target} />
    </div>
  );
}

/** A {@link CaseRow} that can also be dragged onto the canvas, where the pointer lets go. */
function DraggableRow({
  component,
  problem,
  current,
  onAdd,
}: {
  component: ComponentDef;
  problem: string | undefined;
  current: boolean;
  onAdd: () => void;
}) {
  const drag = useComponentDrag(component.name);
  return (
    <CaseRow
      ref={drag.setNodeRef}
      name={component.name}
      problem={problem}
      current={current}
      onAdd={onAdd}
      data-dragging={drag.dragging || undefined}
      {...drag.bodyProps}
    />
  );
}
