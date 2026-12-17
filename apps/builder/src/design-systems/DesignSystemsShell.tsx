import { IconArrowLeft } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import { Brand } from '../panels/toolbar-parts.tsx';
import { Link } from '../router.tsx';
import { Button } from '../ui/button.tsx';

/**
 * The frame of the design-systems pages: the toolbar-height bar with the brand, a way back and the page
 * title, then the page. `back` is where the way back goes.
 */
export function DesignSystemsShell({
  title,
  back,
  aside,
  children,
}: {
  title: string;
  back: { href: string; label: string };
  /** Something small and mono for the right end of the bar. */
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex h-dvh min-w-[1100px] flex-col bg-background">
      <header className="flex h-14 flex-none items-center gap-4 border-b border-ink bg-background px-4">
        <Link
          href="/"
          aria-label="Screen Builder: back to the editor"
          className="outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Brand />
        </Link>
        <Button asChild variant="ghost" className="h-7 px-2.5">
          <Link href={back.href}>
            <IconArrowLeft size={14} stroke={1.75} aria-hidden />
            {back.label}
          </Link>
        </Button>
        <h1 className="text-[15px] font-semibold">{title}</h1>
        {aside && <div className="ml-auto font-mono text-xs text-muted-foreground">{aside}</div>}
      </header>
      {children}
    </div>
  );
}
