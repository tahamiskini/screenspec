import type { PropDef } from '@screen-builder/catalog';
import { findNode, type SpecIssue } from '@screen-builder/spec';
import { useDesignSystem } from '../design-system-context.tsx';
import { describeContainer } from '../editor/describe.ts';
import { useEditor, useIssues } from '../editor/EditorContext.tsx';

/** The error text for one prop: the validator's message and suggestion for it, if it has an issue. */
export function issueFor(issues: readonly SpecIssue[], prop: string): string | undefined {
  const issue = issues.find((candidate) => candidate.path.endsWith(`.props.${prop}`));
  return issue ? [issue.message, issue.suggestion].filter(Boolean).join(' ') : undefined;
}

/**
 * What the props panel shows for the node `id`: its definition in the catalog, where it sits, its issues,
 * its text slots (`mixed` ones also take components, so their text is a list of items), and its props split into editable ones (those with an issue first, so the fix is in
 * view) and ones that can only be set in code.
 */
export function useNodePanel(id: string) {
  const node = useEditor((state) => findNode(state.spec, id)?.node);
  const where = useEditor((state) => {
    const container = findNode(state.spec, id)?.container;
    return container ? describeContainer(state.spec, container) : '';
  });
  const run = useEditor((state) => state.run);
  const { catalog } = useDesignSystem();
  const issues = useIssues().filter((issue) => issue.nodeId === id);
  const def = node ? catalog.components[node.component] : undefined;

  const props: [string, PropDef][] = def ? Object.entries(def.props) : [];
  const textSlots = def
    ? Object.entries(def.slots)
        .filter(([, slot]) => slot.accepts === 'text' || slot.accepts === 'any')
        .map(([slot, { accepts }]) => ({ slot, mixed: accepts === 'any' }))
    : [];
  const editable = props
    .filter(([, prop]) => prop.type.kind !== 'opaque')
    .sort(([a], [b]) => Number(!issueFor(issues, a)) - Number(!issueFor(issues, b)));
  const inCode = props.filter(([, prop]) => prop.type.kind === 'opaque');

  return { node, def, where, issues, run, textSlots, editable, inCode };
}
