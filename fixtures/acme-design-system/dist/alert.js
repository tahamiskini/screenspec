import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { clsx } from 'clsx';
/** A message that stays on the page until the situation changes. */
export function Alert({ tone = 'info', title, className, children, ...rest }) {
    return (_jsxs("div", { role: "alert", className: clsx('acme-alert', `acme-alert-${tone}`, className), ...rest, children: [title ? _jsx("p", { className: "acme-alert-title", children: title }) : null, children ? _jsx("div", { className: "acme-alert-body", children: children }) : null] }));
}
