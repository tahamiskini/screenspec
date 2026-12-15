import { cva, type VariantProps } from 'class-variance-authority';
import { ToggleGroup as ToggleGroupPrimitive } from 'radix-ui';
import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn.ts';

/**
 * A row of toggle buttons (Radix ToggleGroup). With `type="single"` it is a radio group: give it an
 * `aria-label`, and `value` with `onValueChange`. The value is `''` when the chosen item is clicked again.
 */
export function ToggleGroup({
  className,
  ...props
}: ComponentPropsWithRef<typeof ToggleGroupPrimitive.Root>) {
  return <ToggleGroupPrimitive.Root className={cn('flex items-center', className)} {...props} />;
}

const toggleItemVariants = cva(
  'inline-flex cursor-pointer items-center justify-center text-[13px] outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
  {
    variants: {
      variant: {
        segment:
          'px-2.5 py-1 text-muted-foreground hover:text-ink aria-checked:bg-panel aria-checked:font-semibold aria-checked:text-ink',
        chip: 'rounded-full border border-ink bg-panel px-2.5 py-0.5 text-xs leading-snug hover:bg-desk aria-checked:bg-primary aria-checked:text-primary-foreground data-[default]:aria-checked:border-dashed data-[default]:aria-checked:bg-desk data-[default]:aria-checked:font-semibold data-[default]:aria-checked:text-ink',
      },
    },
    defaultVariants: { variant: 'segment' },
  },
);

/** One toggle in a {@link ToggleGroup}: a `segment` of a bordered control, or a pill `chip`. */
export function ToggleGroupItem({
  className,
  variant,
  ...props
}: ComponentPropsWithRef<typeof ToggleGroupPrimitive.Item> &
  VariantProps<typeof toggleItemVariants>) {
  return (
    <ToggleGroupPrimitive.Item
      className={cn(toggleItemVariants({ variant }), className)}
      {...props}
    />
  );
}
