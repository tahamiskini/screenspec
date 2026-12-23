# Getting started

Run Screen Builder on your computer, design a screen, and have your coding agent build it. For what it is and how
it works, see the [README](../README.md).

You need Node 24, pnpm 11 and a coding agent that supports [MCP](https://modelcontextprotocol.io). The examples use
Claude Code.

## 1. Open the builder

```bash
git clone https://github.com/tahamiskini/screenspec.git
cd screenspec
pnpm install
pnpm dev
```

Go to http://localhost:5180 and open `team-members`, or start a new screen and save it. Screens are saved in
`screens/`.

![The builder: components on the left, a "Team members" screen on the canvas, and the selected button's settings on the right](images/builder.png)

The builder has no login. Use it on your own computer, and don't put it on a public server.

## 2. Connect your agent

Run this in your app's folder, with the real path to your copy of this repository:

```bash
claude mcp add screen-builder -- node /path/to/screenspec/packages/mcp-server/src/main.ts --catalogs /path/to/screenspec/catalogs --screens /path/to/screenspec/screens
```

The agent can only read screens. To let it do more, see the options below.

## 3. Ask for the screen

> Implement the team-members screen from Screen Builder.

Your app needs the design system the screen uses. For `team-members`, that's Mantine.

To design with your own components, see [Adding a design system](adding-a-design-system.md).

## More commands

| I want to                                     | Do this                                                         |
| --------------------------------------------- | --------------------------------------------------------------- |
| Export a screen as code or a readable outline | `pnpm cli export login --format tsx` (or `markdown`, `json`)    |
| Check a screen                                | `pnpm cli validate login`                                       |
| See what a library upgrade breaks             | `pnpm cli diff <old catalog> <new catalog>`                     |
| Compare a built page with its design          | `pnpm cli compare login --url <page URL>` (1, 2)                |
| Write agent instructions into `AGENTS.md`     | `pnpm cli agent-docs`                                           |
| Let agents change screens                     | Add `--allow-writes` to the MCP command                         |
| Show screens inside a chat app                | Add `--preview <path to preview.html>` to the MCP command (1)   |
| Let agents compare their work with the design | Add `--preview <path to preview.html> --browser` (1, 2)         |
| Measure accuracy yourself                     | `pnpm harness run --yes`. It calls the model, so it costs money |

1. First run `pnpm build:preview`. It writes `apps/builder/dist-preview/preview.html`.
2. Needs Chromium: `pnpm --filter @screen-builder/screenshot exec playwright install chromium`.

Run `pnpm cli --help` for every option.
