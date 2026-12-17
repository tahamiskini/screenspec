import type { ReactNode } from 'react';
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
export declare const defaultTheme: Theme;
export interface ThemeProviderProps {
    /** Tokens to change; the rest keep their default. */
    theme?: Partial<Theme>;
    /** The app or screen to theme. */
    children?: ReactNode;
}
/** Sets the design tokens as CSS variables on a wrapper around everything inside it. */
export declare function ThemeProvider({ theme, children }: ThemeProviderProps): import("react").JSX.Element;
