import type { CSSProperties, ReactNode } from 'react';

/** The design tokens, as CSS variable values. */
export interface Theme {
  /** The brand colour of primary buttons and focus rings. */
  colorPrimary: string;
  /** The page background. */
  colorBackground: string;
  /** Cards and inputs. */
  colorSurface: string;
  /** Body text. */
  colorText: string;
  /** Secondary text, such as descriptions. */
  colorMuted: string;
  /** Borders of cards and inputs. */
  colorBorder: string;
  /** The danger colour of errors and destructive buttons. */
  colorDanger: string;
  /** The corner radius of controls and cards. */
  radius: string;
  /** The base spacing unit. */
  spacing: string;
  /** The font family. */
  fontFamily: string;
}

/** The theme the provider uses when none is given. */
export const defaultTheme: Theme = {
  colorPrimary: '#4f46e5',
  colorBackground: '#f8fafc',
  colorSurface: '#ffffff',
  colorText: '#0f172a',
  colorMuted: '#64748b',
  colorBorder: '#e2e8f0',
  colorDanger: '#dc2626',
  radius: '8px',
  spacing: '4px',
  fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
};

export interface ThemeProviderProps {
  /** Tokens to change; the rest keep their default. */
  theme?: Partial<Theme>;
  /** The app or screen to theme. */
  children?: ReactNode;
}

const VARIABLES: Readonly<Record<keyof Theme, string>> = {
  colorPrimary: '--acme-color-primary',
  colorBackground: '--acme-color-background',
  colorSurface: '--acme-color-surface',
  colorText: '--acme-color-text',
  colorMuted: '--acme-color-muted',
  colorBorder: '--acme-color-border',
  colorDanger: '--acme-color-danger',
  radius: '--acme-radius',
  spacing: '--acme-spacing',
  fontFamily: '--acme-font-family',
};

/** Sets the design tokens as CSS variables on a wrapper around everything inside it. */
export function ThemeProvider({ theme, children }: ThemeProviderProps) {
  const tokens: Theme = { ...defaultTheme, ...theme };
  const style: Record<string, string> = {};
  for (const key of Object.keys(VARIABLES) as (keyof Theme)[]) {
    style[VARIABLES[key]] = tokens[key];
  }
  return (
    <div className="acme-theme" style={style as CSSProperties}>
      {children}
    </div>
  );
}
