# 36. Private sources: a realistic fixture, a private registry and a git repository

Status: accepted · Date: 2026-12-17 · Builds on: ADR 34 (the wizard and its sources), ADR 35 (visual
check) · Revises: ADR 34's "Not in v3" list (GitHub repositories and a private-registry fixture)

## Context

A team's design system is usually private: it lives in a private GitHub repository, is published to a
private npm registry, or both. ADR 34 supports a local folder (done in M6) and a public-style npm source
(M7), and leaves out a private-registry fixture and GitHub access. What we can show today:

- `fixtures/kite-ui`: three small components inside this repository, linked as a folder. It proves the
  data format, not a team's library: no runtime dependencies, no built output, no compound parts with
  their own exports, no tokens.
- The npm source (M7, not built) runs `pnpm` with the user's own `.npmrc`, so a private registry should
  work, but nothing tests it: not a missing token, a wrong one, or a token leaking into output.
- No way to point at a git repository. A team without a registry has to clone the library by hand and use
  the folder source.

## Decision

**1. A realistic fixture library, `acme-design-system`.** Five components a team would actually have:
`Button` (variants, sizes, a loading state, an icon slot), `TextField` (label, description, error),
`Card` with `Card.Header`, `Card.Body` and `Card.Footer`, `Badge`, and `Alert`. A `ThemeProvider` with
design tokens as CSS variables, one stylesheet, and one real runtime dependency (`clsx`). It is built:
`dist/` with `.d.ts` files and an `exports` map, as ADR 34 expects of a folder. The canonical copy lives
in `fixtures/acme-design-system/` so tests are reproducible offline; it is published from there to the
fixture registry (decision 3) and pushed to the fixture git server (decision 4). Kite stays as the minimal
unit-test fixture.

**2. Local integration first.** Acme is added through the wizard from its folder (the M6 flow, unchanged):
catalog, check kit, two saved screens. Every gap it finds in `extract-ts`, the format or the wizard is
fixed with a fixture, as M7 does for MUI.

**3. A private registry fixture: Verdaccio, in tests only.** `verdaccio` (pinned, past the minimum release
age) is a dev dependency of a small test helper, started in-process on a free port with a config where
`@acme/*` needs a logged-in user (`htpasswd`). Tests publish `@acme/design-system` 1.0.0 and 1.1.0, then
run the M7 npm source against it with a temporary `.npmrc`:

- with a valid token: versions listed, install, extract, upgrade 1.0.0 → 1.1.0 through the diff flow;
- with no token, a wrong token, and a revoked user: a clear message ("the registry refused: log in with
  `npm login --registry …`"), the draft folder removed, nothing else changed;
- the token appears nowhere: not in wizard output, logs, `design-system.json`, the catalog or the
  lockfile.

Tests install into a temporary workspace with its own settings, so the repository's release-age policy is
untouched. Screen Builder still never reads or stores credentials (ADR 34 decision 8).

**4. A git source, not a GitHub integration.** A third source kind:
`{ "kind": "git", "url": "https://github.com/acme/acme-design-system.git", "ref": "v1.2.0" }`.

- **Credentials are git's.** `git` runs as a child process with the user's own credential helper or SSH
  agent, with `GIT_TERMINAL_PROMPT=0` so it fails instead of waiting for a password. Screen Builder never
  asks for, reads or stores a token, and refuses URLs with a user name or token in them. This works the
  same for GitHub, GitLab and a company's own server, with no OAuth app to register.
- **Fetch, then a folder.** The wizard lists tags with `git ls-remote`, the user picks one, and it is
  cloned (shallow, at that tag) into `.screen-builder/sources/<name>/` (gitignored). From there it is a
  folder source: same inspection, extraction and checks. The catalog is pinned to the commit, and
  `design-system.json` records both the tag and the commit.
- **Refresh** fetches newer tags and runs the upgrade flow (ADR 34 decision 10). Losing access later
  doesn't break anything already added: the clone stays, the screens keep working, and only refresh fails,
  with a message.
- **A repository that needs building** (no `dist/`): the check step says so, as for a folder. Screen
  Builder doesn't run the library's build scripts.
- **Failure messages** for each case git reports: no credentials, refused (wrong or revoked), "not found"
  (GitHub answers 404 for a private repository you can't see, so the message says "or you don't have
  access"), unknown tag, network down. Read access is all that's needed; Screen Builder never pushes.

Tests use a local git server: `git http-backend` behind a small Node server with basic authentication,
serving the acme fixture as a bare repository. They cover each failure above, a token revoked between
adding and refreshing, and that no credential appears in output. A checklist in
`docs/adding-a-design-system.md` repeats the main cases by hand against a real private GitHub repository
with a read-only fine-grained token.

**5. Runtime proof with the visual check.** An acme screen built by hand in a small template app (theme
provider, stylesheet, `clsx`) passes `compare` (ADR 35) at 375, 768 and 1280 px against the saved
screen, from each source: folder, registry and git.

## Alternatives considered

- **A GitHub App or OAuth app:** lets Screen Builder list a user's repositories, but needs registering an
  app, a client secret, and storing tokens, which ADR 34 rules out for a local tool. Git's own credentials
  already work everywhere the team's apps do.
- **Let pnpm install git dependencies** (`github:acme/acme-design-system#v1.2.0`): one less step, but
  pnpm runs the package's `prepare` script to build it, which conflicts with blocked install scripts, and
  its errors don't separate "no access" from "not found".
- **A real GitHub repository in automated tests:** the honest test of permissions, but it needs a token in
  CI, is slow and fails when GitHub is down. The local git server covers the logic; the checklist covers
  GitHub itself.
- **Verdaccio in Docker:** closer to a real deployment, but adds Docker to the test setup. In-process is
  enough to test authentication.
- **Replace kite with acme:** kite is small and fast and many tests use it. Acme is for the end-to-end
  proofs.

## Consequences

- Three milestones after M8 (DESIGN.md §17): M9 can start now; M10 needs M7's npm source; M11 needs only
  the folder source.
- `fixtures/acme-design-system` needs a build step before it is linked, published or pushed; its tests
  build it once.
- `.screen-builder/` becomes a gitignored folder for cloned sources.
- Private Storybook integration stays out of scope.
- A team's own freshly published versions may be younger than pnpm's minimum release age. The wizard shows
  such versions as "too new to install" with the reason; changing the policy is left to the team.

## Revision (2026-12-17, M11)

A clone has no `node_modules`, unlike a team's own working folder, so its runtime dependencies (`clsx` for
acme) don't resolve. After cloning, the wizard and `screen-builder fetch` run `pnpm install --prod
--ignore-workspace --ignore-scripts` inside the clone, as a child process with the user's own `.npmrc`
(decision 3's credential rules apply), and link this repository's `react` and `@types/react` into it, since
those are the library's peer and dev dependencies. Install scripts stay off, so a library whose dependencies
need a build step reports it in the check step. A clone's `tsconfig.json` must stand alone: one that extends
a file outside the repository breaks Vite.

## Revision (2026-12-22, M10)

The registry tests run the real pnpm (11.11) against Verdaccio 6.11.4. What differed from the plan:

- **The registry message needs the configured address.** pnpm prints the address of the failed request.
  Many private registries have a path (`https://host/api/npm/team/`), and the host alone would be the wrong
  command. The message now uses `@scope:registry` (or `registry`) as pnpm reports it.
- **pnpm prints part of the token.** A refused install says `Bearer abcd[hidden]`, the first four
  characters. They reached the "What pnpm printed" lines. They are removed now.
- **A refusal is a 401.** No token, a wrong token and a revoked user print the same. pnpm can also be
  refused at the download only, when it has the package's metadata cached.
- **The lockfile holds no address** for a package of a private registry, only its checksum.
- **Losing access has one wider effect.** The saved design system keeps working, and cancelling an upgrade
  still works. But pnpm checks every lockfile entry against its registry again when it has no recorded
  result for that lockfile. Until the person signs in again, adding or removing any package can then be
  refused, with the message that names this registry. With a registry that is down, a save can wait for
  pnpm's retries. Screen Builder does not change that policy.
- **Where pnpm reads the user configuration.** A test sets `PNPM_CONFIG_NPMRC_AUTH_FILE` and
  `XDG_CONFIG_HOME`. `HOME` and `npm_config_userconfig` work too, but a global pnpm setting wins over the
  latter.

Result: the registry tests pass. The hand-written acme app, built from the copy installed from the
registry, differs from the two saved screens by 0.00% at 375, 768 and 1280 px.
