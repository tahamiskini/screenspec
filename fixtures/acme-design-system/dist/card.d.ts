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
export declare function CardHeader({ className, ...rest }: CardHeaderProps): import("react").JSX.Element;
/** The main content of a card. */
export declare function CardBody({ className, ...rest }: CardBodyProps): import("react").JSX.Element;
/** The action area at the bottom of a card. */
export declare function CardFooter({ className, ...rest }: CardFooterProps): import("react").JSX.Element;
declare function CardRoot({ className, ...rest }: CardProps): import("react").JSX.Element;
/** A bordered surface that groups related content, with `Card.Header`, `Card.Body` and `Card.Footer`. */
export declare const Card: typeof CardRoot & {
    Header: typeof CardHeader;
    Body: typeof CardBody;
    Footer: typeof CardFooter;
};
export {};
