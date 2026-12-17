import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { clsx } from 'clsx';
/** A button that triggers an action. */
export function Button({ variant = 'primary', size = 'md', loading = false, leftIcon, disabled, className, type = 'button', children, ...rest }) {
    return (_jsxs("button", { type: type, className: clsx('acme-button', `acme-button-${variant}`, `acme-button-${size}`, className), disabled: disabled || loading, "aria-busy": loading || undefined, ...rest, children: [loading ? (_jsx("span", { className: "acme-spinner", "aria-hidden": "true" })) : leftIcon ? (_jsx("span", { className: "acme-button-icon", "aria-hidden": "true", children: leftIcon })) : null, children] }));
}
