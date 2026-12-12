import { type Container, componentLabel, findNode, type Spec } from '@screen-builder/spec';
import type { InsertTarget } from './new-node.ts';

/** "Card n2", or "region main", for showing where something sits. */
export function describeContainer(spec: Spec, container: Container): string {
  if ('region' in container) {
    return `region ${container.region}`;
  }
  const parent = findNode(spec, container.nodeId)?.node;
  const name = `${parent ? componentLabel(parent.component) : 'node'} ${container.nodeId}`;
  return container.slot === 'children' ? name : `${name} · ${container.slot}`;
}

/** Where a clicked component will go, in words: "Inside Card n2", "After Button n3". */
export function describeTarget(spec: Spec, target: InsertTarget): string {
  if (target.index === undefined) {
    return `End of ${describeContainer(spec, target.container)}`;
  }
  const items =
    'region' in target.container
      ? spec.regions[target.container.region]
      : findNode(spec, target.container.nodeId)?.node.slots?.[target.container.slot];
  const before = items?.[target.index - 1];
  return before && typeof before !== 'string'
    ? `After ${componentLabel(before.component)} ${before.id ?? ''}`.trim()
    : `In ${describeContainer(spec, target.container)}`;
}

/** The region a node sits in, following its parents up. */
export function regionOf(spec: Spec, nodeId: string): string | undefined {
  let found = findNode(spec, nodeId);
  while (found && !('region' in found.container)) {
    found = findNode(spec, found.container.nodeId);
  }
  return found && 'region' in found.container ? found.container.region : undefined;
}
