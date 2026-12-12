import type { SpecIssue } from '@screen-builder/spec';
import { IconAlertTriangle, IconCircleCheck } from '@tabler/icons-react';
import type { ComponentPropsWithRef } from 'react';
import { Badge } from '../ui/badge.tsx';
import { cn } from '../ui/cn.ts';

/** The dock's frame: a labelled section with an ink hairline on top. */
export function IssuesSection({ className, ...props }: ComponentPropsWithRef<'section'>) {
  return (
    <section
      className={cn('shrink-0 border-t border-ink bg-background px-2 pt-3 pb-2', className)}
      {...props}
    />
  );
}

/** The "Issues" heading with a count pill that turns quiet at zero. */
export function IssuesHeader({ count }: { count: number }) {
  return (
    <header className="flex items-center gap-2 px-2 pb-1.5">
      <h2 className="m-0 text-[13px] font-semibold">Issues</h2>
      <Badge variant={count === 0 ? 'secondary' : 'destructive'}>{count}</Badge>
    </header>
  );
}

/** The line shown when the screen has no issues. */
export function IssuesAllClear({ children }: { children: string }) {
  return (
    <p className="m-0 flex items-center gap-2 px-2 pb-1 text-[13px] text-ok">
      <IconCircleCheck size={16} stroke={1.75} aria-hidden />
      {children}
    </p>
  );
}

/** A scrolling list of {@link IssueItem}s, capped in height. */
export function IssueList({ className, ...props }: ComponentPropsWithRef<'ul'>) {
  return <ul className={cn('m-0 max-h-50 list-none overflow-y-auto p-0', className)} {...props} />;
}

/**
 * One finding as a button: a red marker, the message, the fix to try and the spec path. Pass `onClick`
 * to act on it; `disabled` when there is nothing to select.
 */
export function IssueItem({
  issue,
  className,
  ...props
}: ComponentPropsWithRef<'button'> & { issue: SpecIssue }) {
  return (
    <li>
      <button
        type="button"
        className={cn(
          'flex w-full cursor-pointer gap-2.5 rounded-sm p-2 text-left enabled:hover:bg-desk disabled:cursor-default focus-visible:outline-2 focus-visible:outline-ring',
          className,
        )}
        {...props}
      >
        <IconAlertTriangle
          size={16}
          stroke={1.75}
          className="mt-0.5 shrink-0 text-danger"
          aria-hidden
        />
        <span>
          <span className="block text-[13px] leading-[1.45]">{issue.message}</span>
          {issue.suggestion && (
            <span className="block text-[13px] leading-[1.45] font-semibold">
              {issue.suggestion.charAt(0).toUpperCase()}
              {issue.suggestion.slice(1)}
            </span>
          )}
          <code className="mt-0.5 block font-mono text-xs break-all text-muted-foreground">
            {issue.path}
          </code>
        </span>
      </button>
    </li>
  );
}
