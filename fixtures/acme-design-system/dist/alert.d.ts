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
export declare function Alert({ tone, title, className, children, ...rest }: AlertProps): import("react").JSX.Element;
