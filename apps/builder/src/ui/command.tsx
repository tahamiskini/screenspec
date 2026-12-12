import { Command as CommandPrimitive } from 'cmdk';
import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn.ts';

/** A filterable list (cmdk): a {@link CommandInput} and a {@link CommandList} of {@link CommandItem}s. */
export function Command({ className, ...props }: ComponentPropsWithRef<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      className={cn(
        'flex w-full flex-col overflow-hidden bg-popover text-popover-foreground',
        className,
      )}
      {...props}
    />
  );
}

/** The search field at the top of a {@link Command}. */
export function CommandInput({
  className,
  ...props
}: ComponentPropsWithRef<typeof CommandPrimitive.Input>) {
  return (
    <CommandPrimitive.Input
      className={cn(
        'h-9 w-full border-0 border-b border-ink bg-transparent px-3 text-[13px] outline-none placeholder:text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

/** The scrolling list of items. */
export function CommandList({
  className,
  ...props
}: ComponentPropsWithRef<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List
      className={cn('max-h-64 overflow-x-hidden overflow-y-auto p-1', className)}
      {...props}
    />
  );
}

/** Shown when no item matches the search. */
export function CommandEmpty({
  className,
  ...props
}: ComponentPropsWithRef<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      className={cn('px-2 py-4 text-center text-[13px] text-muted-foreground', className)}
      {...props}
    />
  );
}

/** One choice. The highlighted one (arrow keys or pointer) is on the desk tone. */
export function CommandItem({
  className,
  ...props
}: ComponentPropsWithRef<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      className={cn(
        'flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-[13px] outline-none select-none data-[selected=true]:bg-accent',
        className,
      )}
      {...props}
    />
  );
}
