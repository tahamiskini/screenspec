# 37. Comparing with Figma and Storybook

Status: accepted · Date: 2026-12-23 · Builds on: ADR 31 (the accuracy harness), ADR 35 (the visual check)

## Context

The harness compared Screen Builder with one alternative: an agent that gets a screenshot. A team with a mature
design system can do better. It can connect Figma's MCP server for the design and Storybook's for the components,
and let the agent read the library's code. That is the first thing a technical buyer asks about, and we have no
numbers for it.

Our own condition has a second weakness. `get_screen` can return finished TSX, and agents keep it almost unchanged,
so a perfect score shows that the hand-off is lossless, not that the format helps an agent that writes code itself.

The rules below were written before the first run.

## Decision

**1. Two new conditions, both opt-in.** `--conditions` keeps its default (`mcp,baseline`).

- **`figma-storybook`:** Figma's MCP server and Storybook's MCP server. The prompt holds the Figma link, as a
  person would paste it.
- **`mcp-spec`:** our MCP server, but `get_screen` with `format: "tsx"` is refused, so the agent gets the design as
  data and writes the code itself.

Every condition can read the library's installed code, and has the same model, turns, time and file rules.

**2. Four tasks, all with MUI**, which has a public Figma kit.

| Screen        | Task                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------ |
| `mui-login`   | Build a small page                                                                                           |
| `mui-members` | Build a large page: figures, filters, five people, paging. Rows, not a table: our MUI catalog has no `Table` |
| `mui-usage`   | Build a page with a bar chart, which MUI doesn't have. Screen Builder can't draw it                          |
| `mui-invite`  | Change an existing page to a new design without breaking what it does                                        |

`mui-usage` is there because we expect to do badly: the saved screen has no chart. All conditions get the same
sentence with the chart's place and numbers, as a ticket would have. How it looks is only in Figma, since Screen
Builder has no way to show it.

**3. A task is a folder, `apps/harness/tasks/<screen>/`**, and only a screen that needs more than its spec has one:

- `note.md` is added to the prompt of every condition;
- `Start.tsx` is the page the agent starts from;
- `Reference.tsx` is a correct answer by hand. The fake agent writes it, and when the task has `"target":
  "reference"` the visual check compares with it instead of the saved screen;
- `task.json` holds that setting and the behaviour checks: short lists of steps (fill, click, expect text) that run
  in the built app.

**4. Figma's answers are recorded once and replayed.** A small MCP server in the harness offers Figma's read tools
with their real names, descriptions and schemas, and returns the recorded answer for the screen's frame. A node that
was not recorded is an error that says so. This keeps runs repeatable, needs no Figma login in a run, and stays
inside the free plan's monthly limit. Recordings are not committed: they hold parts of someone else's kit.

**5. Storybook is a real one**, `apps/harness/storybook-mui`, with a documented story file for every component the
tasks use. It is built once (`pnpm --filter @screen-builder/harness-storybook-mui build`), and the runner serves its
component docs with Storybook's own `@storybook/mcp`, as a team's published Storybook does: `docs-list`, `docs-show`
and `docs-show-story`. The dev server's add-on is not used. Its other tools are for people who edit the library, and
its instructions ask for shell commands that no condition may run.

**6. How the result is read.** The visual check and invalid props come first: they don't care how the code is
written. Behaviour comes next, for `mui-invite`. The component, prop and spacing scores compare with our own spec
and favour us, so they are shown but don't decide anything. A setup is better on a task when its runs pass the visual
check more often; with three repeats, one run is not a difference. If `figma-storybook` does as well as `mcp`,
the README says so.

A page looks right when at most 1% of its content differs, as in ADR 35, and no single region that differs is
larger than 1% of the content. A dry run showed why the first rule is not enough: two text fields at less than half
their width passed it with 0.28%, because only thin borders differed.

**7. The Figma file is made as a careful designer would make it:** the kit's own components with their real
variants, auto layout with the same gaps, named layers. The user looks at it before any run. Before the runs its
texts, variants and gaps are checked against the saved screens, so an agent isn't blamed for a drawing mistake.

## Limits

- One library, one model, three repeats. It shows a direction.
- No Code Connect, which links Figma components to code: it needs a paid Figma plan. The report says so.
- The Figma kit follows its own MUI version, and small differences from 9.6.0 can cost pixels.

## Alternatives considered

- **Call Figma live in every run:** needs a login inside each run and more reads than the free plan has.
- **Capture our own page into Figma:** quick, but it gives loose layers instead of the kit's components, so it would
  test a badly made Figma file.
- **Score only with the spec comparison:** simple, but it marks a right page as wrong when it is built differently.
