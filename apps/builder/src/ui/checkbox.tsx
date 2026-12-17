import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn.ts';

const box =
  'inline-grid size-4 shrink-0 cursor-pointer appearance-none place-content-center border border-ink bg-panel outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40';

/** A native checkbox: an ink-outlined square, green with a tick when checked. */
export function Checkbox({ className, ...props }: ComponentPropsWithRef<'input'>) {
  return (
    <input
      type="checkbox"
      className={cn(
        box,
        'rounded-sm checked:bg-primary after:h-1 after:w-2 after:-translate-y-px after:-rotate-45 after:border-b-2 after:border-l-2 after:border-paper after:opacity-0 checked:after:opacity-100',
        className,
      )}
      {...props}
    />
  );
}

/** A native radio button: an ink-outlined circle, green with a paper ring when selected. */
export function Radio({ className, ...props }: ComponentPropsWithRef<'input'>) {
  return (
    <input
      type="radio"
      className={cn(
        box,
        'rounded-full checked:border-primary checked:bg-primary checked:shadow-[inset_0_0_0_3px_var(--panel)]',
        className,
      )}
      {...props}
    />
  );
}
