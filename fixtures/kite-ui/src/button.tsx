import type { ComponentPropsWithoutRef, ReactNode } from 'react';

export interface ButtonProps extends ComponentPropsWithoutRef<'button'> {
  /** How prominent the button is. */
  variant?: 'solid' | 'outline';
  /** The button's height and padding. */
  size?: 'sm' | 'md';
  /** Stops the button from being pressed. */
  disabled?: boolean;
  /** The button's label. */
  children?: ReactNode;
}

/** A button that triggers an action. */
export function Button({
  variant = 'solid',
  size = 'md',
  className,
  type = 'button',
  ...rest
}: ButtonProps) {
  const classes = ['kite-button', `kite-button-${variant}`, `kite-button-${size}`, className];
  return <button type={type} className={classes.filter(Boolean).join(' ')} {...rest} />;
}
