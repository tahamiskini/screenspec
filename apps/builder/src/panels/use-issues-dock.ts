import type { SpecIssue } from '@screen-builder/spec';
import { useEditor, useIssues } from '../editor/EditorContext.tsx';

/** What the issues dock shows and does: the validator's findings, and selecting the node one points at. */
export function useIssuesDock() {
  const issues = useIssues();
  const select = useEditor((state) => state.select);

  const selectIssue = (issue: SpecIssue) => {
    if (issue.nodeId) select({ kind: 'node', id: issue.nodeId });
  };

  return { issues, selectIssue };
}
