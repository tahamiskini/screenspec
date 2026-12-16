import type { ComponentPropsWithoutRef, ReactNode } from 'react';

export interface CardProps extends ComponentPropsWithoutRef<'div'> {
  /** The space between the card's edge and its content. */
  padding?: 'none' | 'sm' | 'md';
  /** The card's content. */
  children?: ReactNode;
}

/** A bordered surface that groups related content. */
export function Card({ padding = 'md', className, ...rest }: CardProps) {
  const classes = ['kite-card', `kite-card-${padding}`, className];
  return <div className={classes.filter(Boolean).join(' ')} {...rest} />;
}
