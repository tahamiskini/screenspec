import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn.ts';

/** A keyboard key, in mono on a paper fill. */
export function Kbd({ className, ...props }: ComponentPropsWithRef<'kbd'>) {
  return (
    <kbd
      className={cn(
        'inline-block rounded-sm border border-ink/40 bg-desk/60 px-1 font-mono text-[11px] leading-4',
        className,
      )}
      {...props}
    />
  );
}
