import { DropdownMenu as MenuPrimitive } from 'radix-ui';
import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn.ts';

/** A menu opened from a button (Radix DropdownMenu). */
export function DropdownMenu(props: ComponentPropsWithRef<typeof MenuPrimitive.Root>) {
  return <MenuPrimitive.Root {...props} />;
}

/** The button that opens the menu. Use `asChild` to keep your own button. */
export function DropdownMenuTrigger(props: ComponentPropsWithRef<typeof MenuPrimitive.Trigger>) {
  return <MenuPrimitive.Trigger {...props} />;
}

/** The open menu, in a portal. */
export function DropdownMenuContent({
  className,
  align = 'end',
  sideOffset = 4,
  ...props
}: ComponentPropsWithRef<typeof MenuPrimitive.Content>) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Content
        align={align}
        sideOffset={sideOffset}
        className={cn(
          'z-50 min-w-44 rounded-sm border border-ink bg-popover p-1 text-popover-foreground',
          className,
        )}
        {...props}
      />
    </MenuPrimitive.Portal>
  );
}

/** One menu entry; the focused one is on the desk tone. */
export function DropdownMenuItem({
  className,
  ...props
}: ComponentPropsWithRef<typeof MenuPrimitive.Item>) {
  return (
    <MenuPrimitive.Item
      className={cn(
        'flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-[13px] outline-none select-none data-[highlighted]:bg-accent',
        className,
      )}
      {...props}
    />
  );
}

/** A 1px ink line between groups of entries. */
export function DropdownMenuSeparator({
  className,
  ...props
}: ComponentPropsWithRef<typeof MenuPrimitive.Separator>) {
  return <MenuPrimitive.Separator className={cn('-mx-1 my-1 h-px bg-ink', className)} {...props} />;
}
