# 35. A visual check of built screens

Status: accepted · Date: 2026-12-17 · Builds on: ADR 22 (live view), ADR 28 (device widths), ADR 31
(accuracy harness), ADR 33 (preview file)

## Context

The accuracy harness (ADR 31) reads an agent's code back into a spec and compares it with the saved screen.
With the MCP server, agents scored 100 on components and props and 99.9 on spacing. That score is exact
about code, but it can't see the page:

- A screen can have the right components and props and still look wrong: the app's theme is missing, its
  CSS differs from the canvas frame's, a row wraps at a narrow width, a custom wrapper adds padding.
- DESIGN.md §18 lists "the canvas and the TSX export drift apart" as a risk, with a visual comparison as the
  fix.
- Today a person checks by opening the live view and the app side by side and comparing by eye.
- Claude Code users in a terminal can't see a saved screen at all. The MCP App preview (ADR 33) only shows
  in chat apps; they get a text outline.

## Decision

**1. Two pictures, taken the same way.** Both are taken in headless Chromium with Playwright (already used
by the smoke test and the harness), at a fixed viewport from the builder's device widths (375, 768 or 1280
px), device scale 1, animations off, after fonts load:

- **The design:** the preview file from ADR 33 (`preview.html`), handed the spec. It needs no dev server and
  already renders every registered design system.
- **The built screen:** a URL the user gives (their running app, for example `http://localhost:5173/login`),
  or in the harness the agent's template app served with `vite preview`.

**2. Compare pixels, with a tolerance, and point at regions.** A pure function takes two PNGs and returns
the share of pixels that differ (ignoring anti-aliasing, with `pixelmatch`), the differing regions as boxes
(nearby differing pixels grouped), a diff image and a side-by-side image. A screen passes below a threshold
(starting at 1% of pixels, tuned on the example screens). Different heights count as a difference, not an
error. Regions let a person see _where_ without reading a percentage.

**3. A new edge package, `packages/screenshot`.** It owns the browser (Playwright), loading the preview file
and the comparison. It depends on `catalog` and `spec` only for types. The pure comparison sits in its own
module, tested on fixture PNGs. AGENTS.md and DESIGN.md §4 add it to the places allowed process access.

**4. Where people use it:**

- **CLI:** `screen-builder screenshot <name> [--width]` writes a PNG; `screen-builder compare <name> --url
  <url> [--width]` writes the images and prints the result.
- **Builder:** a Compare panel on the live view page. The user pastes their app's URL and sees the two
  side by side, an overlay with a slider, and the regions outlined. The dev API takes the pictures.
- **MCP, behind `--browser`:** `screenshot_screen { name, width? }` returns the saved screen as an image, so
  terminal hosts can show it and agents can look at it; `compare_screen { name, url, width? }` returns the
  result and the diff image, so an agent can check its own work before saying it's done. Without the flag
  neither tool is listed. The server stays design-system-free: it only loads the preview file it is given
  (as with `--preview`) and calls `packages/screenshot`.
- **Harness:** a visual score per run, next to the code scores. The code scores stay the main measure.

## Alternatives considered

- **Compare element boxes only** (each component's position and size from the DOM): fewer false alarms,
  but it misses colour, font and styling mistakes, which are what the code score already can't see.
- **Compare against the builder's canvas instead of the preview file:** needs the dev server running and
  the builder's chrome cropped out. The preview file renders the same `ScreenView` without either.
- **An AI model judges the two screenshots:** good at spotting what matters, but costs money per check, is
  not repeatable, and is hard to test. A person (or the agent itself, through `compare_screen`) can do that
  on top of the regions.
- **Screenshots in the MCP server without a flag:** every install would need Chromium. Most people only
  read screens.

## Consequences

- Chromium has to be installed for the browser features (`pnpm exec playwright install chromium`); the
  CLI and server say so when it's missing.
- Pixel comparison is noisy across machines (fonts, rendering). Both pictures come from the same browser on
  the same machine, which removes most of it; the threshold handles the rest.
- `pixelmatch` and `pngjs` become dependencies of `packages/screenshot`, pinned to versions older than the
  minimum release age.
- The harness report gains a column; runs take a few seconds longer.
- The tools only compare one route at a time and can't log in: a screen behind a sign-in needs a URL that
  shows it directly.

## Revision (2026-12-17)

Decision 2 measured the share against the whole picture. On the demo login that dilutes real changes: a
screen is mostly empty page, and changing the Cancel button's variant and label differed in 0.27% of a
1280 by 800 picture and passed at 1%. The share is now **differing pixels over the content area**: the box
that holds everything drawn on either picture (anything unlike the colour of the top left pixel) and every
difference, but never less than 10% of the compared picture, so a near-empty page does not explode. The
result also reports `contentArea`. The same Cancel change now scores 2.67% at 1280 px, 4.5% at 768 and 9.1%
at 375, and fails; the correct login and team members screens score 0.00% at all three widths.

The threshold was tuned on the 54 saved harness runs of 2026-12-15 (24 in the first folder, 30 in `-final`; each rebuilt and scored by
`pnpm harness visual`, at 1280 px). Runs whose code scores are perfect and that look right score 0.00% to
0.74%; the visibly wrong runs (baseline agents' padding and spacing, and one MCP run that lost a card's
padding) score 5.0% to 15.0%; the one run in between, a few pixels of text drift down a long shadcn page,
scores 2.21%. Anything from 0.75% to 2.2% gives the same verdicts, so **1% stays**.

## Correction (2026-12-22)

**The visual scores of baseline runs before this date are not valid.** The harness gave a baseline agent a
screenshot of `/view/<name>`, which has 32px of padding around the screen; the design picture has none. An agent
that copied its screenshot exactly was 32px off on every side and failed. In the first MUI runs of 2026-12-22 the
baseline pages started at exactly the screenshot's left edge, 32px from the design's, and all 6 failed at about 5%.
The baseline runs behind the threshold above had the same screenshot, so they are no evidence for its upper end.
What still supports 1%: the correct runs at 0.00% to 0.74%, the MCP runs that lost a card's padding (5.0% and
up), and the broken demo login (2.67% and up).

The harness now gives the baseline the design picture itself, so a perfect copy scores 0.00% (ADR 31, amendment of
2026-12-22). The 6 MUI baseline runs were done again: 2 pass, at 0.63% and 0.67%, and 4 fail, at 4.5% to 5.4%,
with differences you can see: smaller chips, tighter spacing, black text where the design has grey. The two
passing runs still have wrong components and props in their code, so the code scores stay the main measure.

The share also stays small on a mostly white screen: an empty page differs from `mui-login` by only 2.9% and
from `mui-settings` by 4.0%. Read it as pass or fail, not as how close a page is.
