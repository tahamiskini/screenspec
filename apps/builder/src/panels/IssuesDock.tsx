import { ScrollArea, UnstyledButton } from '@mantine/core';
import { IconAlertTriangle, IconCircleCheck } from '@tabler/icons-react';
import { useEditor, useIssues } from '../editor/EditorContext.tsx';

/** The validator's findings, docked under the props. Clicking one selects its node. */
export function IssuesDock() {
  const issues = useIssues();
  const select = useEditor((state) => state.select);
  return (
    <section className="issues" aria-label="Issues">
      <header className="panel-head panel-head-row">
        <h2 className="caps">Issues</h2>
        <span className="count-stamp" data-zero={issues.length === 0 || undefined}>
          {issues.length}
        </span>
      </header>
      {issues.length === 0 ? (
        <p className="issues-clear">
          <IconCircleCheck size={16} stroke={1.75} aria-hidden />
          This screen matches the catalog.
        </p>
      ) : (
        <ScrollArea.Autosize mah={200} type="auto">
          <ul className="issue-list">
            {issues.map((issue) => (
              <li key={`${issue.path}:${issue.code}`}>
                <UnstyledButton
                  className="issue"
                  disabled={!issue.nodeId}
                  onClick={() => issue.nodeId && select({ kind: 'node', id: issue.nodeId })}
                >
                  <IconAlertTriangle size={16} stroke={1.75} className="issue-icon" aria-hidden />
                  <span>
                    <span className="issue-message">{issue.message}</span>
                    {issue.suggestion && (
                      <span className="issue-suggestion">
                        {issue.suggestion.charAt(0).toUpperCase()}
                        {issue.suggestion.slice(1)}
                      </span>
                    )}
                    <code className="issue-path">{issue.path}</code>
                  </span>
                </UnstyledButton>
              </li>
            ))}
          </ul>
        </ScrollArea.Autosize>
      )}
    </section>
  );
}
