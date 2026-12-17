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
export declare function Button({ variant, size, loading, leftIcon, disabled, className, type, children, ...rest }: ButtonProps): import("react").JSX.Element;
