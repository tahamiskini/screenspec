import { componentLabel } from '@screen-builder/spec';
import { IconArrowDownRight, IconPlus, IconSearch } from '@tabler/icons-react';
import { type ComponentPropsWithRef, type ReactNode, useId } from 'react';
import { cn } from '../ui/cn.ts';

/** The panel's heading line: the title, and a quiet `note` on the right that gives way before the title. */
export function CaseHeader({ title, note }: { title: string; note: ReactNode }) {
  return (
    <header className="flex items-baseline justify-between gap-2 px-4 pt-4 pb-2">
      <h2 className="m-0 flex-none text-[15px] font-semibold">{title}</h2>
      <div className="flex min-w-0 items-baseline gap-1.5 text-xs text-muted-foreground">
        {note}
      </div>
    </header>
  );
}

/** A search field with a magnifier. Pass the input's own props (`value`, `onChange`, `aria-label`). */
export function CaseSearch({ className, ...props }: ComponentPropsWithRef<'input'>) {
  return (
    <label className="mx-4 mb-2 flex h-8 items-center gap-2 rounded-sm border border-ink bg-background px-2.5 text-muted-foreground focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30">
      <IconSearch size={14} stroke={1.75} aria-hidden />
      <input
        type="search"
        className={cn(
          'min-w-0 flex-1 appearance-none border-0 bg-transparent p-0 text-[13px] text-ink outline-none placeholder:text-muted-foreground',
          className,
        )}
        {...props}
      />
    </label>
  );
}

/** One category: a mono heading with its count, then its rows. */
export function CaseGroup({
  category,
  count,
  children,
}: {
  category: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <section aria-label={category}>
      <h3 className="mx-2 mt-4 mb-1 flex justify-between font-mono text-[11px] font-semibold">
        {category}
        <span className="font-normal text-muted-foreground tabular-nums">{count}</span>
      </h3>
      <div>{children}</div>
    </section>
  );
}

/**
 * One component's row: a button that adds it, with a quiet "+". The row is yellow on hover, on focus and
 * while it is `current` (the selected node's component). When `problem` is set the button stays focusable
 * but dims, and the reason shows on hover and focus. Rest props go to the row, so it can be a drag source.
 */
export function CaseRow({
  name,
  problem,
  current,
  onAdd,
  className,
  ...props
}: Omit<ComponentPropsWithRef<'div'>, 'onClick'> & {
  name: string;
  problem?: string | undefined;
  current?: boolean;
  onAdd: () => void;
}) {
  const reasonId = useId();
  const label = componentLabel(name);
  return (
    <div
      className={cn(
        'component-row group rounded-sm data-[dragging]:bg-transparent! data-[dragging]:opacity-35 not-data-[unavailable]:hover:bg-highlight not-data-[unavailable]:focus-within:bg-highlight data-[current]:bg-highlight',
        className,
      )}
      data-e2e={`case-row:${name}`}
      data-unavailable={problem ? true : undefined}
      data-current={current || undefined}
      title={problem}
      {...props}
    >
      <button
        type="button"
        onClick={onAdd}
        aria-label={`Add ${label}`}
        // Still focusable, so keyboard users can reach it and hear why it can't be added here
        aria-disabled={problem ? true : undefined}
        aria-describedby={problem ? reasonId : undefined}
        className="flex w-full cursor-pointer items-center gap-2.5 rounded-sm px-2 py-1.5 text-left text-[13.5px] outline-none group-data-[unavailable]:cursor-not-allowed group-data-[unavailable]:opacity-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <span className="min-w-0 truncate">{label}</span>
        <IconPlus
          size={14}
          stroke={2}
          className="ml-auto shrink-0 text-muted-foreground group-hover:text-ink"
          aria-hidden
        />
      </button>
      {problem && (
        <p
          id={reasonId}
          className="m-0 hidden px-2 pb-1.5 text-xs leading-snug text-muted-foreground group-focus-within:block group-hover:block"
        >
          {problem}
        </p>
      )}
    </div>
  );
}

/** The note under the list: where the next add lands. */
export function AddsTo({ target }: { target: string }) {
  return (
    <div className="flex-none border-t border-ink bg-background px-4 py-3">
      <h3 className="m-0 mb-1 text-xs font-semibold">Adds to</h3>
      <p className="m-0 flex items-center gap-1.5 text-[13px]">
        <IconArrowDownRight size={14} stroke={2} className="shrink-0" aria-hidden />
        {target}
      </p>
      <p className="m-0 mt-0.5 text-xs text-muted-foreground">
        Or drag a component to place it anywhere.
      </p>
    </div>
  );
}
