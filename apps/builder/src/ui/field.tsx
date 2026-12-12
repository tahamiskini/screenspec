import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn.ts';

/** A form field: label, optional description, the control, optional error, stacked. */
export function Field({ className, ...props }: ComponentPropsWithRef<'div'>) {
  return <div className={cn('flex flex-col', className)} {...props} />;
}

/** The field's name. Pass `htmlFor` with the control's id. */
export function FieldLabel({ className, ...props }: ComponentPropsWithRef<'label'>) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: callers pass htmlFor or wrap the control
    <label className={cn('mb-0.5 text-[13px] leading-snug font-medium', className)} {...props} />
  );
}

/** Help text under the label. Renders nothing when it has no children. */
export function FieldDescription({ className, children, ...props }: ComponentPropsWithRef<'p'>) {
  if (children === undefined || children === null || children === false) return null;
  return (
    <p className={cn('mb-1.5 text-xs leading-snug text-muted-foreground', className)} {...props}>
      {children}
    </p>
  );
}

/** The error message under a control. Renders nothing when it has no children. */
export function FieldError({ className, children, ...props }: ComponentPropsWithRef<'p'>) {
  if (children === undefined || children === null || children === false) return null;
  return (
    <p className={cn('mt-1 text-xs text-danger', className)} {...props}>
      {children}
    </p>
  );
}
