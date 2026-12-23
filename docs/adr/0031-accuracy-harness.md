# 31. The accuracy harness

Status: accepted · Date: 2026-12-14 · Builds on: ADR 14 (moved the harness to v2)

## Context

The project's promise is that an AI agent turns a saved screen into code that matches it. Today that rests
on one recorded session (`docs/agent-session.md`): Sonnet built login and team-members, `tsc` and the build
passed, and a person looked at the result. That proves nothing general:

- `tsc` can't catch design-system mistakes: `variant="neon"` compiles in Mantine because of `string & {}`.
- One run of two small screens says nothing about bigger screens, the second design system, or spacing.
- Without a baseline there is no way to say the MCP server helps.

ADR 14 kept revision 1's plan for v2: prompts × conditions × repeats with the Claude Agent SDK, scored by a
JSX-to-spec parser. Since then the project grew things the harness must cover: shadcn/ui (ADR 27), `@stack`
spacing with `justify` and `grow` (ADR 30), and bigger example screens such as `project-dashboard`.

## Decision

**1. A manual command, never part of `pnpm check`.** `pnpm harness run` costs money and needs the user's
Anthropic credentials (`ant auth login` or `ANTHROPIC_API_KEY`). It lives in a new `apps/harness`, which
may access files, processes and the network. CI and `pnpm check` only run its scorer tests, on fixtures.

**2. Each run is one agent, one screen, one fresh app.** The runner copies a template app per design system
(Vite + React + Mantine 9.9.0, or the shadcn/ui setup from `adapter-shadcn`) into a temporary folder, then
starts a headless agent with the Claude Agent SDK (`@anthropic-ai/claude-agent-sdk`, `query()`), with:

- a fixed, uncoached prompt: "Implement the `<name>` screen as `src/Screen.tsx`";
- tools limited to reading and writing files in that folder and running its `typecheck` and `build`;
- a cap on turns and a timeout;
- the model's cost, turns and time read from the SDK's final result message.

**3. Two conditions.**

- **MCP:** the `screen-builder` MCP server is connected, pointed at the harness screens.
- **Baseline:** no MCP server; the prompt carries a screenshot of the screen's live view (`/view/<name>`),
  which is what a designer hands a developer today.

> **Amendment, 2026-12-22 (the baseline's picture).** The live view has 32px of padding that the saved screen
> does not, so a perfect copy of it failed the visual score. The baseline now gets the design picture the visual
> score compares with, drawn from the preview file at 1280px. It needs `pnpm build:preview` and Chromium, and no
> running builder, so `--builder-url` is gone.

> **Amendment, 2026-12-23 (more conditions).** ADR 37 adds two opt-in conditions, `mcp-spec` and `figma-storybook`,
> tasks with more than a saved screen, behaviour checks, and a stricter visual rule. A prop name the catalog and
> `raw.json` lack no longer costs invalid-prop points when the code type-checks: it is an HTML attribute or one like
> MUI's `component`.

**4. Scoring parses the agent's code back into a spec.** A JSX-to-spec parser (TypeScript compiler API,
already a dependency) reads `src/Screen.tsx`, keeps JSX elements imported from the design system's module,
and turns spacing wrappers (`Stack`, `Group`, flex `div`s) back into `@stack`. The result is compared with
the saved spec:

| Score         | What it counts                                                                             |
| ------------- | ------------------------------------------------------------------------------------------ |
| Builds        | `typecheck` and `build` pass (gate: a failing run scores 0 on the rest)                    |
| Components    | Tree match: right components, in the right parent, in the right order (tree edit distance) |
| Props         | Matching props and values on matched nodes; text content counts as a prop                  |
| Invalid props | The validator run on the extracted spec: `variant="neon"`, unknown props, bad nesting      |
| Spacing       | Matched stacks with the right direction, gap, align, justify and grow                      |

Each is 0–100 per run. The report gives the mean and spread per screen, condition and design system.
Pixel comparison of screenshots is left out: it is noisy, and a wrong prop with the same look still counts
as a mistake an agent made.

> **Amendment, 2026-12-15 (spacing score).** The first real run of `team-members` wrapped the "Invite someone"
> card's children in a `Stack`, which is sensible because Mantine's `Card` doesn't space its children, but the
> saved screen had no stack there. Spacing scored 0: that extra stack was the only stack anywhere, and an
> unmatched actual stack added all its fields to the denominator. The rule is now: the base is 100 times the
> equal fields in matched stacks over the fields of every expected stack (100 when the design has no stacks);
> each actual stack that matched nothing then takes 5 points off, down to 0. A missing expected stack still
> counts all its fields as wrong. An extra wrapper is a small cost, not a total loss. The design side was fixed
> too: `team-members` now has that stack. Components, props and invalid props are scored as before.

> **Amendment, 2026-12-15 (invalid props and state).** The first screenshot-only run of `team-members` scored 0
> on invalid props, for two reasons that were the scorer's, not the agent's. (1) The agent kept its rows in
> `const [members, setMembers] = useState(initialMembers)`; the parser now reads the initial value of
> `useState` (also `React.useState`, with a type argument, and the lazy `useState(() => value)`), so `.map`
> over the state unrolls and every row counts instead of going missing. (2) The validator flags real Mantine
> that the curated catalog leaves out (`Paper`, `NativeSelect`, style props such as `mb` and `mt`) as
> `unknown_component` and `unknown_prop`. Those are already priced into the components and props scores, so
> they no longer cost invalid-prop points. They are counted as `offCatalog` instead, listed in the run's
> differences as `off-catalog Paper` and `off-catalog prop mb on TextInput`, saved in `score.json` and
> `run.json`, and shown as an "Off-catalog" column (a mean count, not a 0-100 score) in the report. A name is
> off-catalog when the full design system has it: `catalogs/<id>/raw.json` lists every prop of each curated
> component (style props included), and the components come from the design system's package exports (Mantine)
> or `raw.json` (shadcn/ui, which has no package). A component or prop that exists nowhere, a slot given as a
> prop, a bad enum value and a wrong type still cost 10 points each. A component outside the catalog is not
> checked for props.

> **Amendment, 2026-12-15 (style helpers, token gaps, rescore).** The first full run scored MCP `project-dashboard`
> low on spacing for two reasons that were the scorer's. (1) An agent wrote `const col = (gap, extra = {}) =>
> ({ display: 'flex', flexDirection: 'column', gap, ...extra })` and used `style={col(8, { alignItems: 'flex-start' })}`;
> the parser could not evaluate the call, so every stack was missing. The literal evaluator now calls local arrow
> functions, function expressions and function declarations whose body is one returned expression (or `return <expr>`
> as the only statement), binding parameters to the arguments, applying defaults and destructuring, up to the same
> depth cap as local components. Anything else stays unknown. (2) `<Stack gap="sm">` was reported as "code that is
> not a literal" because Mantine's `sm` is 12px and the stack scale has no 12. Mantine's spacing tokens are resolved
> to the default theme's px (xs 10, sm 12, md 16, lg 20, xl 32, from `@mantine/core`'s default theme) and a gap with
> no stack name is kept as a number on the parsed node (`gapPx`), so it is compared as a number and the difference
> reads `gap expected 8, got 12`. It is not put in the spec, so it costs no invalid-prop points. Tailwind gaps
> (`gap-3` is 12px) work the same way. Mantine's `Group` does wrap by default (`flex-wrap: wrap`), so
> `wrap expected false, got true` is a fair difference. `pnpm harness rescore [--out <folder>]` parses and scores the
> saved `Screen.tsx` of each run again against the current saved screens and rewrites `score.json`, `spec.json`, the
> scores in `run.json` and `report.md`, without rebuilding or calling a model: the build outcome, cost, turns and
> time stay, and runs that did not end `ok` keep their failure scores.

**5. A fixed set of screens and runs.** Five screens: `login`, `team-members`, `project-dashboard`,
`shadcn-login`, and `shadcn-settings` (a larger shadcn/ui screen). Five screens × two conditions × three repeats =
30 runs per model. Results go to `harness-results/<date>/` (raw logs, extracted specs, scores) and a
Markdown report; only the report is committed.

## Alternatives considered

- **Claude API with our own tool loop** instead of the Agent SDK: more code, and it wouldn't measure what a
  user actually runs (Claude Code).
- **Spec JSON pasted into the prompt as the baseline:** that measures the format, not the MCP server, and
  nobody hands developers spec JSON without this project.
- **Pixel diffs as the main score:** fuzzy, depends on fonts and timing, and hides wrong props.
- **An LLM judge:** costs more, varies between runs, and the spec already gives an exact answer.

## Consequences

- The README can make measured claims, with numbers and the date they were taken.
- One full run costs money: the recorded session cost $0.22 for two small screens on Sonnet, so 30 runs are
  roughly $10–20 on Sonnet 5.5 and about twice that on Opus 5.5.
- The JSX-to-spec parser becomes the second place that knows how each design system writes a stack, next to
  the adapters' emitters. Its tests reuse the golden TSX exports as input: parsing an export must give back
  the original spec.
- `apps/harness` adds `@anthropic-ai/claude-agent-sdk` (pinned, old enough for the release-age rule).

## Resolved questions

- **Model:** Sonnet 5.5 (`claude-sonnet-5-5`), what most people use for coding. Opus can be added later as a
  flag.
- **Baseline:** a picture of the screen, as in decision 3 and its amendment.
- **Scoring:** parsing the code back into a spec, as in decision 4. No pixel comparison.
- **Repeats:** start with 3 and check the spread after the first full run.
