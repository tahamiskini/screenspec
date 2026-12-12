import type { ComponentPropsWithRef, ReactNode } from 'react';
import { Button } from '../ui/button.tsx';
import { cn } from '../ui/cn.ts';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip.tsx';

/** The panel's top: a name, a mono line under it, and `children` (action buttons) on the right. */
export function PanelHead({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex items-start justify-between gap-3 px-4 pt-4">
      <div className="min-w-0">
        <h2 className="m-0 text-[17px] leading-tight font-semibold">{title}</h2>
        <p className="m-0 mt-0.5 font-mono text-xs break-words text-muted-foreground tabular-nums">
          {subtitle}
        </p>
      </div>
      {children && <div className="flex flex-none gap-1">{children}</div>}
    </header>
  );
}

/** A block of the panel under an ink hairline, with an optional heading. */
export function PanelSection({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="mx-4 mt-4 border-t border-ink/25 pt-3.5">
      {title && <h3 className="m-0 mb-2.5 text-[13px] font-semibold">{title}</h3>}
      {children}
    </section>
  );
}

/** An outlined icon button with a tooltip. `label` is both its accessible name and, by default, the tip. */
export function IconAction({
  label,
  tip = label,
  className,
  children,
  ...props
}: ComponentPropsWithRef<'button'> & { label: string; tip?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          size="icon-sm"
          aria-label={label}
          className={cn('text-muted-foreground hover:text-ink', className)}
          {...props}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );
}

/** A paragraph of plain explanation. */
export function PanelNote({ className, ...props }: ComponentPropsWithRef<'p'>) {
  return <p className={cn('m-0 text-[13px] leading-relaxed', className)} {...props} />;
}

/** Props the panel can't edit, as name and reason pairs. */
export function InCodeList({ children }: { children: ReactNode }) {
  return <ul className="m-0 list-none p-0 text-xs">{children}</ul>;
}

/** One line of an {@link InCodeList}. */
export function InCodeItem({ name, reason }: { name: string; reason: string }) {
  return (
    <li className="flex justify-between gap-3 py-1">
      <code className="font-mono">{name}</code>
      <span className="text-muted-foreground">{reason}</span>
    </li>
  );
}
