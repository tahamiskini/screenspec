import { Tooltip as TooltipPrimitive } from 'radix-ui';
import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn.ts';

/** Wrap the app once: tooltips open after a short delay, and instantly when moving between triggers. */
export function TooltipProvider({
  delayDuration = 300,
  ...props
}: ComponentPropsWithRef<typeof TooltipPrimitive.Provider>) {
  return <TooltipPrimitive.Provider delayDuration={delayDuration} {...props} />;
}

/** One tooltip: put a {@link TooltipTrigger} and a {@link TooltipContent} inside. */
export function Tooltip(props: ComponentPropsWithRef<typeof TooltipPrimitive.Root>) {
  return <TooltipPrimitive.Root {...props} />;
}

/** What the tooltip describes. Use `asChild` to keep the child's own element. */
export function TooltipTrigger(props: ComponentPropsWithRef<typeof TooltipPrimitive.Trigger>) {
  return <TooltipPrimitive.Trigger {...props} />;
}

/** The tooltip's bubble: ink on paper, in a portal. */
export function TooltipContent({
  className,
  sideOffset = 6,
  ...props
}: ComponentPropsWithRef<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        sideOffset={sideOffset}
        className={cn(
          'z-50 rounded-sm bg-ink px-2 py-1 text-xs text-paper shadow-none select-none',
          className,
        )}
        {...props}
      />
    </TooltipPrimitive.Portal>
  );
}
