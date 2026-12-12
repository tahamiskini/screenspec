import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn.ts';

/** The look shared by text fields: 1px ink border, green focus ring, red when `aria-invalid`. */
export const fieldClasses =
  'w-full rounded-sm border border-input bg-panel px-2.5 text-[13px] text-ink outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:border-ink/30 disabled:text-ink/50 aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive/30 read-only:bg-desk/60';

/** A single-line text field. */
export function Input({ className, type = 'text', ...props }: ComponentPropsWithRef<'input'>) {
  return <input type={type} className={cn(fieldClasses, 'h-8', className)} {...props} />;
}
