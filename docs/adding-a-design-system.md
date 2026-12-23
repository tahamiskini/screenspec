# Adding a design system

Add your team's React component library to Screen Builder, so designers build screens from the components
your developers ship. The builder has a wizard for it. You need no adapter code for most libraries.

- [Before you start](#before-you-start)
- [The wizard, step by step](#the-wizard-step-by-step)
- [After saving](#after-saving)
- [Changing your choices later](#changing-your-choices-later)
- [Upgrading the library](#upgrading-the-library)
- [What is in the folder](#what-is-in-the-folder)
- [When data is not enough](#when-data-is-not-enough): `frame.tsx` and `adapter.ts`
- [From the terminal](#from-the-terminal)
- [Writing a full adapter](#writing-a-full-adapter)
- [Problems and fixes](#problems-and-fixes)
- [Private npm registries](#private-npm-registries)
- [More about git sources](#more-about-git-sources)

To try it first, follow the steps with the example library in this repository: the folder
`fixtures/acme-design-system`, with any new name. The pictures below show exactly that.

## Before you start

- The library is made of **React components with TypeScript types**.
- It is **built**: `dist/` with `.d.ts` files, and an `exports` map in `package.json`. A folder of TypeScript
  source can work too, when Vite can compile it as it is.
- You run Screen Builder from your own clone (`pnpm install`, then `pnpm dev`). Add only libraries you trust:
  the builder runs their code, and the canvas is not a sandbox.

| Your library is in            | Choose             | What happens                                                                                       |
| ----------------------------- | ------------------ | -------------------------------------------------------------------------------------------------- |
| A folder on this machine      | **Folder**         | It is linked. Nothing is installed or copied, and the library is not changed                       |
| A git repository, private too | **Git repository** | One tag is cloned with your own git sign-in ([details](#more-about-git-sources))                   |
| npm or a private registry     | **npm package**    | One exact version is installed by pnpm, which reads your own `.npmrc`. Install scripts are not run |

Screen Builder never asks for, reads or stores a token.

## The wizard, step by step

In the builder, open **Design systems** in the toolbar, then **Add design system**. For a folder or git
source, `design-systems/` is not touched until the last step. An npm install makes a draft folder there, and
leaving the wizard deletes it and restores `pnpm-lock.yaml`.

### 1. Find your library

![Step 1: the source, the name and what was found in the library](images/add-design-system/1-find.png)

Choose the source, and give the design system a **name**. Saved screens use the name, so it can't be changed
later. Then **Read folder**, **Clone and read** or **Install and read**, and look at "What we found".

For an npm package:

- A version younger than pnpm's minimum release age is listed but can't be picked.
- pnpm leaves out optional peer dependencies. If the library needs them to draw, tick them under **Install
  more packages with it**. A library styled with Emotion, such as MUI, needs `@emotion/react` and
  `@emotion/styled`, and `@emotion/cache` for its `frame.tsx`.

### 2. Theme and styles

![Step 2: the theme provider, its props, the CSS files and a live sample](images/add-design-system/2-theme.png)

Choose the provider your apps wrap around everything, its props, and the CSS files to load. A provider that needs
a value, such as a language, says so: add it under **Provider props**. The sample on
the right is your real component: go on when it looks right.

If the theme is made in code (`createTheme()`), or you need several providers or fonts, use **Start a
frame.tsx instead** ([more below](#frametsx-the-canvas)). For an npm source the wizard writes the file and
draws with it at once. For a folder or git source, copy the template and create the file after saving.

### 3. Pick components

![Step 3: every component drawn live, with four checks each](images/add-design-system/3-pick.png)

Tick what designers should get. Five to ten components are enough for a first screen, but take a moment here
and in step 4: after saving, components and props are changed [in a file](#changing-your-choices-later), not in
the wizard. A large library has many ticked at first, so **Select none** is a good start.

- **Leave out parts** such as `CardHeader`: you confirm them in the next step.
- **Leave out the layout component** you will use for spacing (`Stack`), or designers see it twice.
- Each component has four checks: found, types read, import resolves, renders. One that doesn't draw says why
  and can still be ticked.

### 4. Props

![Step 4: which props designers can set, and the parts of Card](images/add-design-system/4-props.png)

For each component, switch on what a designer should decide: variant, size, label. Leave the rest to
developers. HTML attributes, `aria-*` and `on*` props are already left out, and **Review** can bring one back.

- **Only these** closes an open list (`'sm' | 'md' | string`) to the values shown. Use it wherever you can: an
  open list accepts any text.
- Switch off styling escape hatches such as `sx`, `style` and `classes`.
- **Parts:** confirm that `Card.Header` goes inside `Card`. Designers can then add it only there. A part is
  offered on its owner's page, so open `Card` to see it.
- **No wrapper on the canvas** is for a part whose styles depend on its place in the page (MUI's `CardContent`
  has extra padding as `:last-child`). Leave it off unless the part looks wrong on the canvas.

"Open" counts decisions nobody has made. They are fine to leave.

### 5. Spacing

![Step 5: a row and a column, and the code they become](images/add-design-system/5-spacing.png)

Designers space things with a built-in Stack. Choose what it becomes in exported code: your library's own
layout component, or a plain flex `div`. For a component, check **Pixels per unit**: `1` when the gap prop
takes pixels, `8` when `spacing={2}` means 16px, as in MUI.

### 6. Check and save

![Step 6: the checks, grouped by component](images/add-design-system/6-check.png)

The checks cover the catalog, the imports, the exported code and drawing. A failing one says how to fix it.
You can save anyway: the failing components are marked. **Save design system** writes the folder and the
catalog, and runs `pnpm install`.

## After saving

1. Reload the builder if it asks you to, then choose **Make a screen with …**.
2. **Restart the MCP server**, so your coding agents see the new design system.
3. Commit `design-systems/<name>/`, `catalogs/<name>@<version>/` and `pnpm-lock.yaml`.

A folder source is recorded as a path, relative or absolute. Teammates need the library at the same place, or
use a git or npm source instead.

To check that a built page matches its design, see [ADR 35](adr/0035-visual-check-of-built-screens.md).

## Changing your choices later

The builder's **Edit** page shows a saved design system and upgrades it, but can't change its components or props
yet. Edit `design-systems/<name>/design-system.json` instead. To add a component, add an entry to
`components`, and what to leave out to `curation.overrides`:

```json
{ "name": "Divider", "import": { "name": "Divider" }, "category": "Layout" }
```

```json
"Divider": { "dropProps": ["sx", "style", "classes"] }
```

Then run `extract` and `check` ([commands](#what-is-in-the-folder)) and restart the MCP server. The library's version
has not changed, so this rewrites the current catalog: removing a component or a prop can break screens that use
it.

## Upgrading the library

Screens stay pinned to the version they were made with, and an upgrade writes a new catalog next to the old one. Open
**Design systems**, then **Edit**:

| Source | What to do                                                      |
| ------ | --------------------------------------------------------------- |
| Folder | Rebuild the library, then **Refresh**                           |
| Git    | **Check for newer tags**, pick one, **Clone and compare**       |
| npm    | **Check for newer versions**, pick one, **Install and compare** |

You then see the added, removed and changed components, and the saved screens the upgrade would break. **Write
new catalog** accepts it. For npm, **Cancel upgrade** puts the old version back. Your choices from the wizard
are kept.

## What is in the folder

`design-systems/<name>/` is found by its name. There is nothing to register.

| File                        | Who writes it                                               |
| --------------------------- | ----------------------------------------------------------- |
| `design-system.json`        | The wizard. You may edit it; it holds every decision        |
| `package.json`              | The wizard and pnpm                                         |
| `tsconfig.json`             | The wizard                                                  |
| `props.ts`, `components.ts` | Generated. Never edit them                                  |
| `frame.tsx`, `adapter.ts`   | You, and only when you need them. Saving never changes them |

The fields of `design-system.json`:

| Field        | What it holds                                                                                                                                                                                                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `source`     | `{ kind: 'folder', path }`, `{ kind: 'npm', package, version }` or `{ kind: 'git', url, ref, commit }`                                                                                                                                                                                                       |
| `components` | One entry per component, in display order: `name`, `import`, `category`, `inline` (sits in a line, like a button; `{ "unless": "fullWidth" }` when a boolean prop makes it take the row), `preview` (sample props and text), `parts`, `starter` (what a new one contains), `bare` (no wrapper on the canvas) |
| `curation`   | `props`: rules for every component (`dropInheritedFrom`, `keepInherited`, and `dropMatching` with globs such as `on*`). `overrides`: per component (`dropProps`, `closeEnums`, `slots`, `addSlots`, `containment`, `description`)                                                                            |
| `theme`      | `provider` (its `import` and `props`) and `css` (files to load)                                                                                                                                                                                                                                              |
| `spacing`    | `{ kind: 'flex' }`, or `{ kind: 'component' }` with `import`, `gap`, `gapUnit` and `direction`                                                                                                                                                                                                               |
| `listed`     | `false` hides it from new screens. Saved screens still open                                                                                                                                                                                                                                                  |

In `import`, `from` defaults to the package name, `member` is `Header` for `Card.Header`, and `kind` is
`default` for a default export. The types, with comments, are in
[`design-system-file.ts`](../packages/catalog/src/design-system-file.ts). `design-systems/acme` and
`design-systems/mui` are complete examples.

After editing the file, or adding or removing a `frame.tsx` or `adapter.ts`, run:

```bash
pnpm cli extract --ds <name>
```

```bash
pnpm cli check --ds <name>
```

`extract` also reports rules that match nothing, for example a dropped prop the library no longer has.

## When data is not enough

### `frame.tsx`: the canvas

It runs in the browser and wraps everything on the canvas, in place of the provider in the JSON. Export
`Frame`, and optionally `entries` for what data can't say about a component:

```tsx
import { ThemeProvider } from '@acme/design-system';
import type { ReactNode } from 'react';

/** Wraps the canvas. */
export function Frame({
  children,
}: {
  children?: ReactNode;
  frameDocument?: Document;
  env?: string;
}) {
  return <ThemeProvider>{children}</ThemeProvider>;
}

/** A button takes the row when its width is 100%. Data can only name a boolean prop. */
export const entries = {
  Button: { inline: (props: Readonly<Record<string, unknown>>) => props.width !== '100%' },
};
```

Put what data can say in `design-system.json` instead: the terminal and the MCP server never load `frame.tsx`,
so an `inline` function here doesn't reach the code your agents get.

The canvas is an iframe. `frameDocument` is its document: a library that adds styles or pop-ups to the page
at run time must be pointed at it, or they land in the builder instead. `design-systems/mui/frame.tsx` does
this for Emotion. `env` is `'test'` in unit tests.

### `adapter.ts`: extraction

It runs in Node when a catalog is extracted, and changes what was read from the types. Export `source`:

```ts
import type { DesignSystemSource } from '@screen-builder/catalog';

/** Gives every component without a description a short one. */
export function source(base: DesignSystemSource): DesignSystemSource {
  return {
    ...base,
    extract: (components) =>
      base.extract(components).map((component) => ({
        ...component,
        description: component.description ?? `The ${component.name} of our library.`,
      })),
  };
}
```

The wizard's preview doesn't run `adapter.ts`; the CLI does. Never import one of these files from the other.

## From the terminal

`create-adapter` writes the same folder without the wizard, with every component it can read and a `TODO.md` of
open decisions:

```bash
pnpm cli create-adapter our-team --folder ../our-ui
```

```bash
pnpm cli create-adapter our-team --package @our-team/ui --version 2.5.0
```

Work through `TODO.md`, delete it, then run `extract` and `check` as above. `pnpm cli extract` also takes
`--storybook <dir>`, to add examples and descriptions from a Storybook project.

## Writing a full adapter

Mantine and shadcn/ui have hand-written adapters, from before the format existed. Write one only when the
library can't be described as data plus the two files above, for example when its components are copied into
each app and have no package.

The contract has two parts, both in `packages/catalog`:

- **[`DesignSystemSource`](../packages/catalog/src/source.ts)**, for Node:
  - `identify()` returns the name and version that catalogs and screens are pinned to.
  - `extract(components)` returns each component with every prop, nothing dropped.
  - `curation` says what to drop, close or add ([`curation.ts`](../packages/catalog/src/curation.ts)).
- **[`ComponentMap`](../packages/catalog/src/component-map.ts)**, for the browser: for each component how to
  `render` and `import` it, plus the canvas `provider` and `stack`, which writes the built-in Stack as code.

Keep them in separate entry points: the browser must never load the TypeScript compiler. Use
`packages/adapter-shadcn` as the model, then register the adapter by hand:

1. `SOURCES` in [`packages/cli/src/sources.ts`](../packages/cli/src/sources.ts), and `STACK_EMITTERS` in
   [`screens.ts`](../packages/cli/src/screens.ts) next to it.
2. `maps` in [`apps/builder/src/design-systems.ts`](../apps/builder/src/design-systems.ts), with the CSS of the
   canvas.
3. The package as a dependency of the CLI and the builder, and its rule in
   [`tooling/boundaries.test.ts`](../tooling/boundaries.test.ts).
4. Tests with `packages/check-kit`, as in the two existing adapters.

A design system with its own adapter is read-only in the builder.

## Problems and fixes

| What you see                                     | What to do                                                                                                                 |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| "Types: none found", or props that can't be read | Build the library, and point `types` or `exports` in its `package.json` at the `.d.ts` files                               |
| A component doesn't draw                         | Read the reason under it. Usually a provider (step 2) or an optional peer dependency (step 1) is missing                   |
| Components draw without styles                   | Tick the CSS file in step 2. If the library makes its styles at run time, it needs a `frame.tsx` that uses `frameDocument` |
| "Install scripts did not run"                    | Usually fine. If the library needs one, approve that package under `allowBuilds` in `pnpm-workspace.yaml`                  |
| A version is "too new to install"                | Pick an older one, or wait. It is your pnpm's minimum release age                                                          |
| The registry refuses you                         | Sign in with the `npm login` command the message shows, then try again ([details](#private-npm-registries))                |
| `extract` says a curation rule matched nothing   | The library no longer has that prop. Remove the rule from `design-system.json`                                             |
| An agent can't see the design system             | Restart the MCP server                                                                                                     |
| After a fresh checkout, a git source is missing  | Run `pnpm cli fetch`. An npm source needs only `pnpm install`                                                              |

## Private npm registries

pnpm reads your own `.npmrc`, so set up the registry once, as for your apps. First say where your scope's
packages are, in `~/.npmrc`:

```ini
@your-team:registry=https://npm.your-company.example/
```

Then sign in:

```bash
npm login --registry https://npm.your-company.example/
```

`npm login` stores the token in `~/.npmrc`. Screen Builder never asks for it, reads it or stores it. It is
not in `design-system.json`, the catalog or `pnpm-lock.yaml`. The lockfile holds only the package's
checksum.

| Message                             | What it means                                                                                                     |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| "The registry refused you"          | No token, a wrong or expired one, or your access was removed. Run the `npm login` command shown                   |
| "Package not found"                 | The name is wrong, or the scope line is missing, so pnpm asked the public registry                                |
| "The registry could not be reached" | The address, your network, a VPN or a proxy                                                                       |
| "Too new to install"                | The version is younger than pnpm's minimum release age, one day by default. This also holds for your own releases |

Your team decides about fresh releases: pnpm has settings for that (`minimumReleaseAge` and
`minimumReleaseAgeExclude` in `pnpm-workspace.yaml`). Screen Builder never changes them. Its version list
does not read the exclude list yet, so an excluded package's new release is still shown as too new.

If you lose access, what you added keeps working. But pnpm sometimes checks the whole lockfile against the
registries again. Then adding or removing any package can be refused until you sign in again. The same holds
while the registry is down or your VPN is off: saving another design system can wait a long time and fail.

## More about git sources

A design system can come from a tag of a git repository, a private one included (ADR 36 decision 4). Git
signs in with your own credential helper or SSH agent. Screen Builder never asks for, reads or stores a
token, and refuses a URL with a user name or token in it. The tag is cloned (shallow) into
`.screen-builder/sources/<name>/`, which git ignores, and from there it works like a folder source. The
library must ship built output (`dist/` with `.d.ts` files and an `exports` map): Screen Builder doesn't run
its build scripts. Only its runtime dependencies are installed (`pnpm install --prod --ignore-scripts`
inside the clone).

After a fresh checkout of Screen Builder the clone is missing. Run `pnpm cli fetch` (or `--ds <name>`): it
clones every git source at the commit `design-system.json` records, and refuses a tag that moved.

### Checking it against a real private GitHub repository (by hand, once)

The automated tests use a local git server. This checklist covers GitHub itself. Tick each step and note
anything that surprised you in the milestone's gaps notes.

1. Create a **private** repository, for example `your-user/acme-design-system-test`. Copy
   `fixtures/acme-design-system` into it (without `node_modules`), including `dist/`. Replace its
   `tsconfig.json` with one that doesn't `extends` this repository's base (`makeAcmeRepo` in
   `packages/adapter-generic/src/testing/git-server.ts` writes one). Push, and tag `v1.0.0`.
2. Make `v1.1.0`: add a `'brand'` tone to the `tone` union in `dist/badge.d.ts` and a `.acme-badge-brand`
   rule to `dist/styles.css`, bump `version` in `package.json`, push and tag `v1.1.0`.
3. Create a **fine-grained personal access token** limited to that one repository, with only
   **Contents: Read-only**. Don't put it anywhere in Screen Builder.
4. Sign in through git's credential helper, not the URL. For example `gh auth login` (choose HTTPS and
   paste the token), or enter the token once in Git Credential Manager when git asks. Check with
   `git ls-remote https://github.com/your-user/acme-design-system-test.git`.
5. In the builder: Design systems, Add design system, **Git repository**. Enter a name and the
   `https://github.com/…​.git` URL, **List versions**, pick `v1.0.0`, **Clone and read**, and go through
   the steps as for acme from a folder. Expect: both tags listed, the Card parts to confirm, all checks passing,
   and `design-system.json` with `kind: "git"`, the URL, `v1.0.0` and a 40-character commit. The list page
   shows `git: github.com/your-user/acme-design-system-test@v1.0.0`.
6. Open the design system's page, **Check for newer tags**, pick `v1.1.0`, **Clone and compare**. Expect the
   diff to show `Badge` changed (the `brand` tone). **Write new catalog**; both catalogs stay in `catalogs/`.
7. Revoke the token on GitHub (Settings, Developer settings, Fine-grained tokens, Delete) and remove it
   from the credential helper's cache if it keeps one. Click **Check for newer tags** again. Expect "The host
   refused your credentials" (or "Repository not found" if GitHub answers 404 for the repository), a line
   saying nothing was changed, and no change to `design-systems/<name>/`, `catalogs/` or the saved screens.
   Open a saved screen: it still loads and renders.
8. Fresh checkout: delete `.screen-builder/` and reload the builder. The design system's row says to run
   `pnpm cli fetch --ds <name>`. With the token valid again, run it: the clone returns at the recorded commit.
   With it revoked, it prints the refused message.
9. **SSH variant.** Add the repository again under another name with `git@github.com:your-user/acme-design-system-test.git`
   and a key loaded in your SSH agent. Expect the same result. With no key loaded, expect "The host accepted no
   SSH key".
10. Look for the token in `design-systems/<name>/design-system.json`, `package.json`, `pnpm-lock.yaml`,
    `catalogs/` and the dev server's output: it must appear nowhere.

Status (2026-12-22): done over **SSH** with a real private GitHub repository. Listing the tags, adding `v1.0.0`,
upgrading to `v1.1.0` and losing access worked as described. Access was lost by deleting the repository, so
GitHub answered "Repository not found". Not done yet: signing in with an HTTPS token (steps 3, 4 and 7) and the
fresh checkout (step 8).
