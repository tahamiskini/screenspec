import { clsx } from 'clsx';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';

export interface CardProps extends ComponentPropsWithoutRef<'div'> {
  /** The card's header, body and footer. */
  children?: ReactNode;
}

export interface CardHeaderProps extends ComponentPropsWithoutRef<'div'> {
  /** The card's title, and anything beside it. */
  children?: ReactNode;
}

export interface CardBodyProps extends ComponentPropsWithoutRef<'div'> {
  /** The card's content. */
  children?: ReactNode;
}

export interface CardFooterProps extends ComponentPropsWithoutRef<'div'> {
  /** Actions, usually buttons. */
  children?: ReactNode;
}

/** The title area at the top of a card. */
export function CardHeader({ className, ...rest }: CardHeaderProps) {
  return <div className={clsx('acme-card-header', className)} {...rest} />;
}

/** The main content of a card. */
export function CardBody({ className, ...rest }: CardBodyProps) {
  return <div className={clsx('acme-card-body', className)} {...rest} />;
}

/** The action area at the bottom of a card. */
export function CardFooter({ className, ...rest }: CardFooterProps) {
  return <div className={clsx('acme-card-footer', className)} {...rest} />;
}

function CardRoot({ className, ...rest }: CardProps) {
  return <div className={clsx('acme-card', className)} {...rest} />;
}

/** A bordered surface that groups related content, with `Card.Header`, `Card.Body` and `Card.Footer`. */
export const Card = Object.assign(CardRoot, {
  Header: CardHeader,
  Body: CardBody,
  Footer: CardFooter,
});
