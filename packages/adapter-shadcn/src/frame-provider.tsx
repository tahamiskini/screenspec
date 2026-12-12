import type { ReactNode } from 'react';

/** What the builder passes to a component map's `provider` (see `ComponentMap.provider`). */
export interface FrameProviderProps {
  readonly children: ReactNode;
  /** The document the screen is rendered into. Unused: shadcn/ui needs no portals for these components. */
  readonly frameDocument: Document;
  readonly env: 'default' | 'test';
}

/**
 * shadcn/ui's theme for a screen shown in another document. `frame.css` defines the colour and radius
 * variables on `.shadcn-theme`, so the wrapper is what carries the theme. Light only.
 */
export function ShadcnFrameProvider({ children }: FrameProviderProps) {
  return <div className="shadcn-theme bg-background font-sans text-foreground">{children}</div>;
}
