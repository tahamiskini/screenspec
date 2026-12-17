import { jsx as _jsx } from "react/jsx-runtime";
import { clsx } from 'clsx';
/** A small label for a status or a count. */
export function Badge({ tone = 'neutral', className, ...rest }) {
    return _jsx("span", { className: clsx('acme-badge', `acme-badge-${tone}`, className), ...rest });
}
