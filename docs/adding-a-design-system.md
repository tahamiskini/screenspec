# Adding a design system

The rest of this guide (the wizard, the folder and npm sources and the adapter contract) comes with M7. This
file has the one section M11 needs.

## Git source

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

Status: not done yet.
