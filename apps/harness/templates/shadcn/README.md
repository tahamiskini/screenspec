# Harness template: shadcn/ui

The app each shadcn/ui harness run starts from (ADR 31). The runner copies it to a temporary folder; the
agent replaces `src/Screen.tsx`, and the runner then runs `typecheck` and `build`. The components in
`src/components/ui` are copies of `packages/adapter-shadcn/ui`, imported as `@/components/ui/<name>`, with
Tailwind v4 and the neutral theme from the adapter's `frame.css`. `src/main.tsx` renders the screen's default
export, or its one exported component.
