import { type ComponentPropsWithoutRef, type ReactNode } from 'react';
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
export declare function TextField({ label, description, error, className, id, type, ...rest }: TextFieldProps): import("react").JSX.Element;
