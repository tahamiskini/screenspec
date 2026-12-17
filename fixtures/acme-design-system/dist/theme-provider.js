import { jsx as _jsx } from "react/jsx-runtime";
/** The theme the provider uses when none is given. */
export const defaultTheme = {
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
const VARIABLES = {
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
export function ThemeProvider({ theme, children }) {
    const tokens = { ...defaultTheme, ...theme };
    const style = {};
    for (const key of Object.keys(VARIABLES)) {
        style[VARIABLES[key]] = tokens[key];
    }
    return (_jsx("div", { className: "acme-theme", style: style, children: children }));
}
