import { clsx } from 'clsx';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';

export interface BadgeProps extends ComponentPropsWithoutRef<'span'> {
  /** The colour that says what the badge means. */
  tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
  /** The badge's label. */
  children?: ReactNode;
}

/** A small label for a status or a count. */
export function Badge({ tone = 'neutral', className, ...rest }: BadgeProps) {
  return <span className={clsx('acme-badge', `acme-badge-${tone}`, className)} {...rest} />;
}
