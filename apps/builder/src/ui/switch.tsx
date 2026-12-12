import { Switch as SwitchPrimitive } from 'radix-ui';
import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn.ts';

/** An on/off switch (Radix Switch): green when on, an ink-outlined track when off. */
export function Switch({
  className,
  ...props
}: ComponentPropsWithRef<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        'peer inline-flex h-[18px] w-8 shrink-0 cursor-pointer items-center rounded-full border border-ink bg-desk outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[state=checked]:bg-primary disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="pointer-events-none block size-3 translate-x-[2px] rounded-full border border-ink bg-paper transition-transform data-[state=checked]:translate-x-[16px] data-[state=checked]:border-primary-foreground" />
    </SwitchPrimitive.Root>
  );
}
