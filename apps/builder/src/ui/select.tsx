import { IconCheck, IconChevronDown } from '@tabler/icons-react';
import { Select as SelectPrimitive } from 'radix-ui';
import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn.ts';
import { fieldClasses } from './input.tsx';

/** A choice from a closed list (Radix Select). Controlled with `value` and `onValueChange`. */
export function Select(props: ComponentPropsWithRef<typeof SelectPrimitive.Root>) {
  return <SelectPrimitive.Root {...props} />;
}

/** Shows the chosen item's text, or `placeholder`. Goes inside a {@link SelectTrigger}. */
export function SelectValue(props: ComponentPropsWithRef<typeof SelectPrimitive.Value>) {
  return <SelectPrimitive.Value {...props} />;
}

/** The field-looking button that opens the list. Pair it with a label through `id`. */
export function SelectTrigger({
  className,
  children,
  ...props
}: ComponentPropsWithRef<typeof SelectPrimitive.Trigger>) {
  return (
    <SelectPrimitive.Trigger
      className={cn(
        fieldClasses,
        'flex h-8 cursor-pointer items-center justify-between gap-2 text-left data-[placeholder]:text-muted-foreground',
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <IconChevronDown size={14} stroke={1.75} className="shrink-0" aria-hidden />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

/** The open list, in a portal. */
export function SelectContent({
  className,
  children,
  position = 'popper',
  ...props
}: ComponentPropsWithRef<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        position={position}
        sideOffset={4}
        className={cn(
          'z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden rounded-sm border border-ink bg-popover text-popover-foreground',
          className,
        )}
        {...props}
      >
        <SelectPrimitive.Viewport className="p-1">{children}</SelectPrimitive.Viewport>
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

/** One choice; the highlighted one is on the desk tone and the chosen one has a check. */
export function SelectItem({
  className,
  children,
  ...props
}: ComponentPropsWithRef<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      className={cn(
        'relative flex cursor-pointer items-center rounded-sm py-1.5 pr-8 pl-2 text-[13px] outline-none select-none data-[highlighted]:bg-accent',
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="absolute right-2 inline-flex">
        <IconCheck size={14} stroke={2} aria-hidden />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}
