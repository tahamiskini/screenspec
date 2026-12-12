import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn.ts';

/** The look of a {@link Badge}: a small pill with a 1px ink outline. */
export const badgeVariants = cva(
  'inline-flex min-w-5 items-center justify-center gap-1 rounded-full border px-2 text-xs font-semibold leading-[18px] tabular-nums whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'border-primary bg-primary text-primary-foreground',
        secondary: 'border-border bg-secondary text-secondary-foreground',
        destructive: 'border-destructive bg-destructive text-white',
        outline: 'border-border text-foreground',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

/** A short label or count. `asChild` renders the badge's classes onto its only child instead of a span. */
export function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: ComponentPropsWithRef<'span'> & VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot.Root : 'span';
  return <Component className={cn(badgeVariants({ variant }), className)} {...props} />;
}
