import { clsx } from 'clsx';
import { type ComponentPropsWithoutRef, type ReactNode, useId } from 'react';

export interface TextFieldProps extends Omit<ComponentPropsWithoutRef<'input'>, 'children'> {
  /** The label above the input. */
  label?: ReactNode;
  /** Help text under the input. */
  description?: ReactNode;
  /** An error message under the input. It also marks the input invalid. */
  error?: ReactNode;
  /** The hint shown while the input is empty. */
  placeholder?: string;
  /** Stops the input from being edited. */
  disabled?: boolean;
}

/** A single-line text input with a label, a description and an error message. */
export function TextField({
  label,
  description,
  error,
  className,
  id,
  type = 'text',
  ...rest
}: TextFieldProps) {
  const generated = useId();
  const inputId = id ?? generated;
  const descriptionId = `${inputId}-description`;
  const errorId = `${inputId}-error`;
  const describedBy = [description ? descriptionId : null, error ? errorId : null]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={clsx('acme-field', className)}>
      {label ? (
        <label className="acme-field-label" htmlFor={inputId}>
          {label}
        </label>
      ) : null}
      <input
        id={inputId}
        type={type}
        className={clsx('acme-input', error && 'acme-input-invalid')}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        {...rest}
      />
      {description ? (
        <p className="acme-field-description" id={descriptionId}>
          {description}
        </p>
      ) : null}
      {error ? (
        <p className="acme-field-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
