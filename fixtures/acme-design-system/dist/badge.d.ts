import type { ComponentPropsWithoutRef, ReactNode } from 'react';
export interface BadgeProps extends ComponentPropsWithoutRef<'span'> {
    /** The colour that says what the badge means. */
    tone?: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
    /** The badge's label. */
    children?: ReactNode;
}
/** A small label for a status or a count. */
export declare function Badge({ tone, className, ...rest }: BadgeProps): import("react").JSX.Element;
