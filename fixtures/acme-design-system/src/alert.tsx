import { clsx } from 'clsx';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';

export interface AlertProps extends Omit<ComponentPropsWithoutRef<'div'>, 'title'> {
  /** The colour and meaning of the message. */
  tone?: 'info' | 'success' | 'warning' | 'danger';
  /** A short heading. */
  title?: string;
  /** The message. */
  children?: ReactNode;
}

/** A message that stays on the page until the situation changes. */
export function Alert({ tone = 'info', title, className, children, ...rest }: AlertProps) {
  return (
    <div role="alert" className={clsx('acme-alert', `acme-alert-${tone}`, className)} {...rest}>
      {title ? <p className="acme-alert-title">{title}</p> : null}
      {children ? <div className="acme-alert-body">{children}</div> : null}
    </div>
  );
}
