import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { clsx } from 'clsx';
import { useId } from 'react';
/** A single-line text input with a label, a description and an error message. */
export function TextField({ label, description, error, className, id, type = 'text', ...rest }) {
    const generated = useId();
    const inputId = id ?? generated;
    const descriptionId = `${inputId}-description`;
    const errorId = `${inputId}-error`;
    const describedBy = [description ? descriptionId : null, error ? errorId : null]
        .filter(Boolean)
        .join(' ');
    return (_jsxs("div", { className: clsx('acme-field', className), children: [label ? (_jsx("label", { className: "acme-field-label", htmlFor: inputId, children: label })) : null, _jsx("input", { id: inputId, type: type, className: clsx('acme-input', error && 'acme-input-invalid'), "aria-invalid": error ? true : undefined, "aria-describedby": describedBy || undefined, ...rest }), description ? (_jsx("p", { className: "acme-field-description", id: descriptionId, children: description })) : null, error ? (_jsx("p", { className: "acme-field-error", id: errorId, children: error })) : null] }));
}
