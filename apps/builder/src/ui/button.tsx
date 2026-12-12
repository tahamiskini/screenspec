import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn.ts';

/**
 * The look of a {@link Button}: `outline` is the everyday ink-bordered button, `highlight` is the one
 * yellow call to action with a hard shadow, `ghost` has no border until hovered.
 */
export const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-ink text-[13px] font-medium whitespace-nowrap transition-colors outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:border-ink/30 disabled:text-ink/40 disabled:shadow-none [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        outline: 'bg-panel text-ink enabled:hover:bg-desk disabled:bg-panel',
        highlight: 'bg-highlight text-ink shadow-hard enabled:hover:brightness-95 disabled:bg-desk',
        ghost: 'border-transparent bg-transparent text-ink enabled:hover:bg-desk',
      },
      size: {
        default: 'h-[34px] px-3',
        icon: 'size-[34px]',
        'icon-sm': 'size-7',
      },
    },
    defaultVariants: { variant: 'outline', size: 'default' },
  },
);

/** A button. `asChild` puts the button's classes on its only child, e.g. a link. */
export function Button({
  className,
  variant,
  size,
  type = 'button',
  asChild = false,
  ...props
}: ComponentPropsWithRef<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Component = asChild ? Slot.Root : 'button';
  return (
    <Component
      type={asChild ? undefined : type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
