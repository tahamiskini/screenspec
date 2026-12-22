# Harness template: MUI

The app each MUI harness run starts from (ADR 34 decision 7, ADR 31). The runner copies it to a temporary
folder; the agent replaces `src/Screen.tsx`, and the runner then runs `typecheck` and `build`. `src/main.tsx`
renders the screen's default export, or its one exported component, inside a `ThemeProvider` with the default
theme and `CssBaseline`, as the design system's `frame.tsx` does for the builder's canvas.
