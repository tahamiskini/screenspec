import type { CSSProperties, ReactNode } from 'react';

export interface ThemeProviderProps {
  /** The accent colour of buttons, as a CSS colour. */
  accent?: string;
  children?: ReactNode;
}

/** Sets the theme's CSS variables for everything inside it. */
export function ThemeProvider({ accent = '#5f3dc4', children }: ThemeProviderProps) {
  return (
    <div className="kite-theme" style={{ '--kite-accent': accent } as CSSProperties}>
      {children}
    </div>
  );
}
