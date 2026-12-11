import type { ComponentDef } from '@screen-builder/catalog';
import { createElement } from 'react';
import { componentMap } from '../catalog.ts';

/** A live sample of a component, as shown in its compartment in the list and under the drag cursor. */
export function ComponentSample({ component }: { component: ComponentDef }) {
  const entry = componentMap.components[component.name];
  if (entry?.preview === false) {
    // Parts only render inside their parent, so the sample is their name in code
    return <code className="compartment-symbol">{component.origin.symbol}</code>;
  }
  return (
    entry &&
    createElement(
      entry.render,
      { ...entry.preview?.props },
      // Inputs take no children, so only components with a children slot get text
      entry.preview?.text ?? (component.slots.children ? component.name : undefined),
    )
  );
}
