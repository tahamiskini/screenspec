import type { ComponentPropsWithRef } from 'react';
import { cn } from './cn.ts';
import { fieldClasses } from './input.tsx';

/** A multi-line text field that grows with its content. */
export function Textarea({ className, ...props }: ComponentPropsWithRef<'textarea'>) {
  return (
    <textarea
      className={cn(
        fieldClasses,
        'min-h-8 py-1.5 leading-snug field-sizing-content resize-none',
        className,
      )}
      {...props}
    />
  );
}
