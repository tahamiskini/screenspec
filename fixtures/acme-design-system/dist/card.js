import { jsx as _jsx } from "react/jsx-runtime";
import { clsx } from 'clsx';
/** The title area at the top of a card. */
export function CardHeader({ className, ...rest }) {
    return _jsx("div", { className: clsx('acme-card-header', className), ...rest });
}
/** The main content of a card. */
export function CardBody({ className, ...rest }) {
    return _jsx("div", { className: clsx('acme-card-body', className), ...rest });
}
/** The action area at the bottom of a card. */
export function CardFooter({ className, ...rest }) {
    return _jsx("div", { className: clsx('acme-card-footer', className), ...rest });
}
function CardRoot({ className, ...rest }) {
    return _jsx("div", { className: clsx('acme-card', className), ...rest });
}
/** A bordered surface that groups related content, with `Card.Header`, `Card.Body` and `Card.Footer`. */
export const Card = Object.assign(CardRoot, {
    Header: CardHeader,
    Body: CardBody,
    Footer: CardFooter,
});
