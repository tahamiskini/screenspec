# 34. Adding a design system through a wizard

Status: accepted · Date: 2026-12-17 · Builds on: ADR 3 (pluggable design systems), ADR 8 (declarative
curation), ADR 13 (pinned specs), ADR 27 (several design systems at once)

## Context

v1 and v2 proved that the core never names a design system: shadcn/ui fitted in without touching `catalog`,
`spec` or `mcp-server`. But adding a design system is still work only this repository's authors can do:

- About 600 hand-written lines in 8 files per adapter (`adapter.ts`, `curation.ts`, `component-map.ts`,
  `frame-provider.tsx`, `frame.css`, `stack.ts`, `module.ts`, `props.ts`), plus tests.
- Four places to register it: `SOURCES` in the CLI, the stack emitters in the CLI, the builder's
  `design-systems.ts` registry, and `tooling/boundaries.test.ts`.
- Nothing says which of those decisions need a person (which props designers may set, the allowed values,
  what goes inside what) and which a program could fill in (where each component's props type is, how to
  import it).

Most teams that would use Screen Builder have their own component library. If they can't add it, they can't
use the tool. The people who own a design system are often designers or front-end developers who would
rather answer questions on a screen than read our adapters.

## Decision

**1. A design system is described by data: `design-systems/<name>/design-system.json`.** It holds what the
wizard asks (decision 4):

- where the library comes from (decision 11): a local folder (`{ "kind": "folder", "path": "../acme-ui" }`)
  or an npm package at an exact version (`{ "kind": "npm", "package": "@acme/ui", "version": "2.5.0" }`);
- the components: export name, category, sample props for the component list, `inline`, the parts it
  contains (`Card.Section` inside `Card`), and how it is imported: `"import": { "from": "@acme/ui/button",
  "name": "Button", "kind": "named" }`, where `from` defaults to the package root and `kind` (`named` or
  `default`) to `named`. This is the existing `ImportRef` (ADR 27 added the per-component module) plus an
  optional `kind`. A default import is also recorded in the catalog, as `importKind: 'default'` on the
  component (IR version 3, like IR 2's `module`), since the MCP server and the CLI write imports from the
  catalog alone;
- the curation: the same rules as the `Curation` type (ADR 8), except that `dropMatching` is a list of
  globs on prop names (`"data-*"`, `"on*Capture"`), not regular expressions. The generic adapter turns each
  into an anchored `RegExp`, so the `Curation` type doesn't change and a pattern can't be invalid or slow;
- the theme, for the simple case: the provider export and its props, and the CSS files the canvas frame
  loads (decision 2 covers the rest);
- spacing: either one of the library's components (for example a `Stack`, with which prop takes the gap and
  the direction) or plain CSS flex.

An optional `"listed": false` keeps a design system out of the builder's list for new screens (a test fixture
such as `kite`); its saved screens still open, and the CLI and the check kit still see it.

Sample props only make the component list and the previews look right; whether a prop is editable is
decided by the curation alone. The format's types live in `catalog`; it is parsed with Zod where it is read
(CLI and dev API), as untrusted input. Each `design-systems/<name>/` folder is a workspace package with its
own `package.json`, so the library is installed there. The folder name is the design system's identity in
specs and catalogs (ADR 13, 27): the wizard refuses a name already taken, and renaming is not supported.

**2. One generic adapter reads any such folder, with two optional escape hatches.** It writes a small
generated `props.ts` (`export type ButtonProps = ComponentProps<typeof Button>`, the shadcn/ui approach) so
`extract-ts` can find every props type the same way, and builds the `DesignSystemSource`, the component map
and the stack emitter from the JSON. Code that data can't express goes in one of two hand-written files,
split the way today's adapters already are (`adapter.ts` versus `frame-provider.tsx`):

- `frame.tsx` (browser side): exports a `Frame` component that wraps the canvas. Theme creation
  (`createTheme`), nested providers, localization, icon registries, fonts and any other start-up code go
  here. Without it, the JSON theme is used. It may also export `entries`, changes to component map entries
  that data can't express (an `inline` that is a function of props, a computed `starter`), because the map
  is built in the browser, which never loads `adapter.ts`.
- `adapter.ts` (Node side): overrides the `DesignSystemSource` only, that is, parts of extraction (the CLI
  loads it when it exists). Extraction never runs `frame.tsx`, and the browser never loads `adapter.ts`.

Mantine and shadcn/ui keep their hand-written adapters; moving them to the format is optional and not part
of v3.

**3. Design systems are found, not registered.** The CLI and the builder list `design-systems/*/`
(the builder with `import.meta.glob`, like catalogs today). A generated `design-systems/<name>/components.ts`
imports each component explicitly from its `import` entry (never `export *`, since libraries spread their
components over subpaths and default exports), plus the provider or `Frame`, and gives Vite a static module
to load lazily. The boundaries test allows `design-systems/*` to name a design system, like `adapter-*`. The
MCP preview file (ADR 33) is built from whatever is found.

**4. A six-step wizard in the builder.** A new route, `/design-systems/new` (and `/design-systems/<name>`
to edit and upgrade), reached from the design-system picker and the New screen dialog. The theme comes
before any component is drawn, because a component can't render before its provider and styles exist:

| Step                 | The user                                                                            | The builder                                                                                                                                          |
| -------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Find your library | Picks a folder, or types a package name and picks a version; optionally a Storybook | Reads the folder's `package.json` and types; for npm, lists versions old enough for the minimum release age and installs the chosen one (decision 8) |
| 2. Theme and styles  | Chooses the provider and CSS files, or starts a `frame.tsx`                         | Suggests likely exports (`*Provider`, `create*Theme`); renders one sample component to prove it                                                      |
| 3. Pick components   | Ticks the ones designers get                                                        | Draws each one live, with its status (below)                                                                                                         |
| 4. Props             | Switches props on or off, lists allowed values, confirms parts                      | Pre-fills from defaults, Storybook args and type unions; counts open decisions                                                                       |
| 5. Spacing           | Picks a Stack component or plain flex                                               | Shows a row and a column written both ways                                                                                                           |
| 6. Check and save    | Watches a checklist turn green, then saves                                          | Runs decision 6's checks; writes the folder and runs `extract`                                                                                       |

Each component shows four separate states: found in the package, types read, import resolves, renders. A
component that doesn't render yet stays selectable and is marked so, with the reason; it is not called
unsupported. The `frame.tsx` started in step 2 is written from a template the wizard offers (for example
`createTheme` and `ThemeProvider`); the user fills it in their editor and the step re-renders when it
changes.

The wizard's state is local to its route; server data goes through TanStack Query, like saved screens.

The builder gets three ways in. A "Design systems" icon button in the toolbar, after Open and New screen, opens
`/design-systems`, a list with each design system's name, source, component count and status (catalog matches
the installed version, or "folder changed: <version> available" with Refresh and Edit). The built-in,
hand-written ones are listed read-only and can't be edited; one with `"listed": false` is not shown. The list
has an "Add design system" button for `/design-systems/new`, and the design-system picker ends with an "Add
design system…" item that goes to the same place. On the last step, Save stays enabled when checks fail: the
failing components are marked in the component list, as above, and the user decides.

**5. The builder's dev API does the work, reusing existing code.** New routes under `/api/design-systems`:
`link` (a folder source, decision 11), `versions` (`pnpm view`, filtered by the minimum release age) and
`install` (decision 8) for npm, `inspect` (runs
`extract-ts` and `storybook-source` on the installed package), `draft` (builds a draft catalog and the list
of open decisions), `check` (decision 6) and `PUT /<name>` (writes the folder and the catalog). The CLI gets
`create-adapter <name> --package <pkg>`, which writes the same files with every decision marked `TODO`, for
people who prefer the terminal. (M6 builds the folder form, `create-adapter <name> --folder <path>`; since
`design-system.json` has no place for a `TODO`, the open decisions go in a `TODO.md` beside it, and the npm
form comes with M7.)

**6. One shared check kit, with results that say what to do.** The checks Mantine and shadcn/ui each wrote
for themselves become exported helpers in `packages/check-kit` that any adapter runs in one line (the CLI's
`check --ds <name>` runs them for a design system folder, and a test runs them for every folder found): every catalog component has a map entry
and the other way round; the catalog is valid; generated imports resolve; a sample screen with every
component and its parts exports to TSX that type-checks; the stack emitter's output compiles. The wizard's
last step runs the same helpers, and also renders every component in the canvas frame with its error
boundary. Each result is `{ stage, component?, status, message, fix? }`, with `stage` one of `discovery`,
`types`, `curation`, `import`, `catalog`, `export`, `stack` and `render`, so the wizard groups results by
component and shows the fix.

**7. The proof is MUI, added from npm only through the wizard.** Anything that had to be done outside it is a gap,
fixed in the wizard or the format before v3 is done. Filling in the `frame.tsx` the wizard started counts as
inside the wizard; that file is code by design. The support boundary:

- About six components chosen to cover the hard cases, including one with parts: for example `Button`,
  `TextField`, `Chip`, `Typography`, and `Card` with `CardContent`.
- `ComponentProps<typeof X>` on MUI's `OverridableComponent` gives the props of the default element. That is
  accepted: the polymorphic `component` prop is dropped, so the default element is the only one.
- `sx`, `classes`, `slotProps` and `slots` are dropped by curation; they are styling escape hatches, not
  design decisions.
- Inherited HTML attributes are dropped by curation, as for shadcn/ui. Open or generic unions are closed
  (`closeEnums`) or dropped, never left as free text.
- "Works" means: the selected props are usable in the builder, the generated imports are MUI's real public
  ones, every component previews, the TSX export of two MUI screens type-checks, and both screens join the
  accuracy harness with a MUI template app.

**8. Local and trusted only.** The wizard runs in a developer's own clone of Screen Builder, with that
developer's access to their registries. A design system is trusted code, like any dependency added to an
app: installing and loading it runs its code, and the canvas iframe is not a security sandbox. A hosted or
multi-tenant version needs a separate decision.

- **A folder source installs nothing.** The library's own repository keeps its dependencies; the wizard only
  links it (decision 11). The rules below are for the npm source.
- **Install before inspect, no staging.** The order is: list versions; the user confirms one; `pnpm add`
  into a draft `design-systems/<name>/`; inspect; configure; save. Cancelling deletes the draft folder.
  Versions are exact (`savePrefix: ""`) and the lockfile records them.
- **Credentials.** `pnpm` runs as a child process with the user's own `.npmrc` and environment, so private
  packages work as they do in the team's apps. Screen Builder never reads, stores, logs or returns registry
  credentials; `pnpm` output shown in the wizard has lines with `_authToken` or `_auth` removed.
- **Install scripts** stay blocked (pnpm's default, `allowBuilds`). The wizard lists any package that asks
  to run one and does not approve it; the user decides in `pnpm-workspace.yaml`.
- **The dev API.** Routes that change anything (including today's screen saves) require
  `Content-Type: application/json` and an `Origin` equal to the dev server's own, so another web page open
  in the same browser can't call them. `<name>` must match `^[a-z][a-z0-9-]*$`; writes stay inside
  `design-systems/<name>/`. The dev server stays bound to localhost.

**9. Who owns each file.** The JSON is the source of every integration decision; generated files are
reproducible; hand-written files are never touched.

| File                        | Owner                                                         | When the wizard runs again                                    |
| --------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------- |
| `design-system.json`        | The source of truth. The wizard writes it; people may edit it | Read, then written back                                       |
| `package.json`, lockfile    | pnpm                                                          | Changed only by an install or upgrade                         |
| `props.ts`, `components.ts` | Generated, with a "do not edit" header                        | Always regenerated                                            |
| `frame.tsx`, `adapter.ts`   | People                                                        | Never written; the check step lists which parts they override |

Where an override and the JSON disagree, the override wins and the check step says so.

**10. Upgrading reuses the upgrade check.** `/design-systems/<name>` shows when the installed version and
the newest catalog differ ("installed 2.5, catalog 2.4"), and offers an upgrade: install the version, rerun
`extract` with the same curation (it lives in the JSON, so nothing a person decided is lost), report stale
rules (ADR 8), and show the CLI `diff` report (`packages/cli/src/upgrade.ts`): removed components, changed
props, and the saved screens the upgrade would break. The new catalog folder is written only after the user
accepts it; the old one stays for the screens pinned to it (ADR 13).

**11. Two sources, a local folder first.** Many teams' libraries live unpublished in their own repository,
and a folder needs no registry, credentials or install, so it is the first source the wizard supports; npm
follows.

- **Folder.** The user picks the library's folder (absolute, or relative to the repository). The wizard
  writes `design-systems/<name>/package.json` with a `link:` dependency on it, so everything after (finding
  components, `props.ts`, `components.ts`, extraction) works the same for both sources. The builder's Vite
  config allows that folder in `server.fs.allow`, read from the JSON files it finds.
- **Built or source.** A folder with built output (`dist/` and `.d.ts` files, `exports` in `package.json`)
  is the expected case. A folder of TypeScript source works when Vite can compile it as it is; anything else
  the library's own build needs (Tailwind, CSS modules, SVG imports) is reported by the check step as a
  `render` or `import` result with the fix, usually "build the library and point at its output".
- **Version.** A folder has no published version, so the catalog is pinned to its `package.json` version
  plus a short hash of its type declarations, as shadcn/ui is pinned to a content hash (ADR 13). A change in
  the folder shows as a new version in the edit page, and decision 10's upgrade flow applies.
- **The adapter contract** (`DesignSystemSource`, `ComponentMap`, the JSON format and the two escape hatches)
  is documented in `docs/adding-a-design-system.md`, for teams who write a full adapter instead.

## Alternatives considered

- **Commands and a guide only** (`create-adapter`, then edit files): far less to build, but only comfortable
  for developers, and it leaves the person to discover which decisions matter. Kept as the power-user path,
  not the main one.
- **Keep adapters as TypeScript and have the wizard write code:** expresses anything, but a screen can't
  read back and edit code it wrote. Data with two escape hatches keeps the wizard re-runnable.
- **An installable tool** (`npx screen-builder` inside the team's own app): what a finished product looks
  like, but it needs a build step (Node won't strip types inside `node_modules`) and publishing our packages
  to npm. The data format keeps that open as a later packaging job.
- **Radix Themes as the proof:** small, clean types, quick to finish, but it would prove less. MUI's
  generic `OverridableComponent` types and `sx` prop are the honest test of `extract-ts`.
- **Keep the whole design system (configuration and code) in a folder outside the repo:** the CLI, the
  builder and the MCP server would each need to be told where it is. Instead the configuration stays in
  `design-systems/` and only the library's code is linked from outside (decision 11).
- **npm first:** MUI needs it, but it brings the registry, credentials and install scripts into the first
  milestone, while most company libraries can be pointed at as a folder.
- **Inspect before installing**, from a tarball in a staging folder: lets a user look before committing to
  a package, but needs its own dependency resolution for the type declarations. Installing into a draft
  folder that cancelling deletes gives nearly the same with pnpm doing the work.
- **Regular expressions in the JSON:** no more useful than globs for prop names, and a pattern could be
  invalid or slow.
- **`export *` from the package root:** short, but wrong for libraries with subpath or default exports.

## Consequences

- A team adds its library by forking or cloning Screen Builder and running the wizard; pulling our updates
  is up to them.
- The builder grows a second area (the wizard) with its own e2e test: adding a small fixture library from
  step 1 to a saved screen.
- `extract-ts` will meet types it hasn't seen (MUI's overridable components, polymorphic `component` props).
  The MUI milestone budgets for fixing them, with fixtures.
- The workspace's `packages` list gains `design-systems/*`, and `AGENTS.md` and DESIGN.md §4 list it as a
  place that may name a design system.
- A new or upgraded design system appears in a running MCP server only after a restart, and a running Vite
  server may need one to pick up the new dependency; the wizard's last step says so.
- The origin check makes today's screen-save routes stricter. It rejects only requests from other pages.
- Not in v3: a hosted or multi-tenant version, GitHub repository and private Storybook integration (with
  their authentication), inspection before install, a private-registry fixture, renaming a design system,
  finding a library's entry points automatically, and frameworks other than React (the canvas, `extract-ts`
  and the TSX export all assume React).

## Revision (2026-12-17, M7 part A: the npm source)

Built to decision 8, with these differences, found by running pnpm 11.11:

- **pnpm 11 fails an install whose dependencies have unapproved build scripts** (`strict-dep-builds` is on by
  default: `ERR_PNPM_IGNORED_BUILDS`, exit 1) and writes `name: set this to true or false` placeholders for
  them into the root `pnpm-workspace.yaml`. The wizard runs `pnpm add` with `--config.strict-dep-builds=false`
  for that one command, reads the "Ignored build scripts" warning, returns the package names as
  `ignoredBuilds`, and puts `pnpm-workspace.yaml` back exactly as it was. Scripts stay blocked and the policy
  stays the team's. The save step's `pnpm install --filter` gets the same treatment.
- **The minimum release age** is read with `pnpm config get minimum-release-age` in the repository (it prints
  `undefined` while nothing sets it); pnpm 11's own default, `24 * 60` minutes, is used then. The versions
  route marks younger versions `tooNew`, and the install route refuses them (`npm_too_new`) before touching
  anything.
- **Cancelling restores the lockfile.** `pnpm add` inside `design-systems/<name>/` changes the root
  `pnpm-lock.yaml`. Before it runs, that file and `pnpm-workspace.yaml` (and, for an upgrade, the folder's
  `package.json`) are copied to `.screen-builder/snapshots/<name>/`; a failed install, `POST /npm/cancel`
  and leaving the wizard put them back and delete the draft folder. Saving drops the snapshot.
- **Upgrading installs in place** instead of staging: the new version replaces the old one in the folder's
  `node_modules` while the saved `design-system.json` and catalog stay as they were, the diff runs against
  it, and "Cancel upgrade" relinks the saved version from the pnpm store (offline, frozen lockfile). A
  save whose file names another version than the one installed is refused. A staged copy would need a
  second workspace package, so a second importer in the lockfile.
- **Errors** are classified from pnpm's own output (`pnpm view` answers `{"error":{code,message}}` on
  stdout): not found, unauthorized (401 and 403, with `npm login --registry <the registry of the failing
  request>`, so a scoped registry names its own URL), network, too new, unknown version, other. pnpm echoes
  the first four characters of a token it found in `.npmrc`; every line shown goes through one scrub helper
  that also drops lines naming `_authToken`, `_auth` and `_password`.
- `create-adapter <name> --package <pkg> [--version <exact>]` does the same install from the terminal.

## Revision (2026-12-22, M7 part B: the MUI proof)

Adding `@mui/material` 9.6.0 through the wizard changed these:

- **An export can need an optional peer that is not installed** (MUI's `PigmentGrid` imports
  `@mui/material-pigment-css`). The wizard's preview bundle loads each module on its own, so such a module
  shows the reason on its component and the others still draw.
- **Optional peers are the design system's own dependencies.** pnpm may take one from another package of the
  repository; the wizard offers to add it anyway. For a library with `@emotion/react` it also offers
  `@emotion/cache`, and the `frame.tsx` it starts then puts Emotion's styles into the canvas frame.
- **Confirmed parts are curated** by the same default rules as ticked components.
- **`bare` in a component entry** draws it on the canvas without the selection wrapper, for a component whose
  styles depend on its place in the DOM (`CardContent`'s `:last-child`). It is a switch on a confirmed part.
- **`gapUnit` in the spacing entry:** pixels in one unit of the gap prop (8 for MUI's `spacing`).
- **The wizard writes the `frame.tsx` it offers** into an npm install's draft folder, and never replaces one.
- **A canvas wrapper takes on its component's `min-width`**, so a crowded row shrinks as the exported one does.
- **Not built: editing in the builder.** Decision 4 says `/design-systems/<name>` edits a design system. It shows and
  upgrades it; components and props are changed in `design-system.json` by hand, as the guide explains.
