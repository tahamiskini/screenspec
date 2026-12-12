import { cva, type VariantProps } from 'class-variance-authority';
import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn.ts';

const alertVariants = cva('flex flex-col items-start gap-2 rounded-sm border p-3 text-[13px]', {
  variants: {
    variant: {
      default: 'border-ink bg-panel text-ink',
      destructive: 'border-danger bg-panel text-ink',
    },
  },
  defaultVariants: { variant: 'default' },
});

/** A boxed message. It has `role="alert"`, so screen readers announce it when it appears. */
export function Alert({
  className,
  variant,
  ...props
}: ComponentPropsWithRef<'div'> & VariantProps<typeof alertVariants>) {
  return <div role="alert" className={cn(alertVariants({ variant }), className)} {...props} />;
}

/** The alert's heading line; put an icon first and it sits beside the text. */
export function AlertTitle({ className, ...props }: ComponentPropsWithRef<'p'>) {
  return (
    <p
      className={cn('m-0 flex items-center gap-1.5 font-semibold [&_svg]:shrink-0', className)}
      {...props}
    />
  );
}

/** The alert's body text. */
export function AlertDescription({ className, ...props }: ComponentPropsWithRef<'p'>) {
  return <p className={cn('m-0 break-words text-muted-foreground', className)} {...props} />;
}
