import { clsx } from 'clsx';
import type { ComponentPropsWithoutRef, ReactNode } from 'react';

export interface ButtonProps extends ComponentPropsWithoutRef<'button'> {
  /** How prominent the button is, and whether it is destructive. */
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  /** The button's height and padding. */
  size?: 'sm' | 'md' | 'lg';
  /** Shows a spinner and stops the button from being pressed. */
  loading?: boolean;
  /** An icon shown before the label. */
  leftIcon?: ReactNode;
  /** Stops the button from being pressed. */
  disabled?: boolean;
  /** The button's label. */
  children?: ReactNode;
}

/** A button that triggers an action. */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon,
  disabled,
  className,
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={clsx('acme-button', `acme-button-${variant}`, `acme-button-${size}`, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <span className="acme-spinner" aria-hidden="true" />
      ) : leftIcon ? (
        <span className="acme-button-icon" aria-hidden="true">
          {leftIcon}
        </span>
      ) : null}
      {children}
    </button>
  );
}
