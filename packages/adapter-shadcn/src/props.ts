import type { ComponentProps } from 'react';
import type { Badge } from '../ui/badge.tsx';
import type { Button } from '../ui/button.tsx';
import type { Card, CardContent, CardFooter, CardHeader, CardTitle } from '../ui/card.tsx';
import type { Input } from '../ui/input.tsx';
import type { Label } from '../ui/label.tsx';

/*
 * shadcn/ui components don't export their props types, so the extractor reads them from the
 * components themselves. A variant prop is typed `'a' | 'b' | null | undefined` by cva; `NoNull` drops the
 * null. The `*Docs` interfaces only add the descriptions and defaults that the components keep in code
 * (`variant = 'default'`), where the extractor can't see them.
 */
type NoNull<P> = { [K in keyof P]: NonNullable<P[K]> };

interface ButtonDocs {
  /** The look of the button. @default 'default' */
  variant?: unknown;
  /** The height and padding of the button. @default 'default' */
  size?: unknown;
}
interface BadgeDocs {
  /** The look of the badge. @default 'default' */
  variant?: unknown;
}

export type ButtonProps = ButtonDocs & NoNull<ComponentProps<typeof Button>>;
export type BadgeProps = BadgeDocs & NoNull<ComponentProps<typeof Badge>>;
export type InputProps = ComponentProps<typeof Input>;
export type LabelProps = ComponentProps<typeof Label>;
export type CardProps = ComponentProps<typeof Card>;
export type CardHeaderProps = ComponentProps<typeof CardHeader>;
export type CardTitleProps = ComponentProps<typeof CardTitle>;
export type CardContentProps = ComponentProps<typeof CardContent>;
export type CardFooterProps = ComponentProps<typeof CardFooter>;
