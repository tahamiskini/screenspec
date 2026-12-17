import type { ComponentPropsWithRef } from 'react';
import { cn } from '../ui/cn.ts';

/**
 * A design system's name with its version after it: the name in the text colour, the version small, mono
 * and muted, cut off with an ellipsis when the room runs out. The whole label's `title` and its text
 * read as the full id, e.g. "orbit 1.0.0".
 */
export function DesignSystemLabel({
  name,
  version,
  className,
  ...props
}: Omit<ComponentPropsWithRef<'span'>, 'children' | 'title'> & { name: string; version: string }) {
  return (
    <span
      title={`${name} ${version}`}
      className={cn('inline-flex min-w-0 items-baseline gap-1.5 whitespace-nowrap', className)}
      {...props}
    >
      <span className="flex-none font-medium text-ink">{name}</span>{' '}
      <span className="min-w-0 truncate font-mono text-[11px] text-muted-foreground">
        {version}
      </span>
    </span>
  );
}
