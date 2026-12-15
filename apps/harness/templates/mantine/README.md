# Harness template: Mantine

The app each Mantine harness run starts from (ADR 31). The runner copies it to a temporary folder; the agent
replaces `src/Screen.tsx`, and the runner then runs `typecheck` and `build`. `src/main.tsx` renders the
screen's default export, or its one exported component, inside a `MantineProvider`.
