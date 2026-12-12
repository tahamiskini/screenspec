import {
  IssueItem,
  IssueList,
  IssuesAllClear,
  IssuesHeader,
  IssuesSection,
} from './issues-view.tsx';
import { useIssuesDock } from './use-issues-dock.ts';

/** The validator's findings, docked under the props. Clicking one selects its node. */
export function IssuesDock() {
  const { issues, selectIssue } = useIssuesDock();

  return (
    <IssuesSection aria-label="Issues">
      <IssuesHeader count={issues.length} />
      {issues.length === 0 ? (
        <IssuesAllClear>This screen matches the catalog.</IssuesAllClear>
      ) : (
        <IssueList>
          {issues.map((issue) => (
            <IssueItem
              key={`${issue.path}:${issue.code}`}
              issue={issue}
              disabled={!issue.nodeId}
              onClick={() => selectIssue(issue)}
            />
          ))}
        </IssueList>
      )}
    </IssuesSection>
  );
}
