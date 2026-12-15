# 33. A screen preview as an MCP App

Status: accepted · Date: 2026-12-15 · Builds on: ADR 6, ADR 22 (live view), ADR 28 (iframe canvas)

## Context

v2 lists an "MCP App preview": when someone talks to an agent about a saved screen, the chat shows the
screen itself, rendered with the real components, not only text. Today the closest thing is the live view at
`/view/<name>`, which needs the builder's dev server and a browser.

MCP Apps are the first official MCP extension (`io.modelcontextprotocol/ui`, spec stable since 2026-01-26):

- A server offers an HTML document as a resource with a `ui://` URI and the MIME type
  `text/html;profile=mcp-app`, and a tool points to it with `_meta.ui.resourceUri`.
- When the tool is called, the host loads the HTML into a sandboxed iframe and sends it the tool's input and
  result over `postMessage`. The view can call the server's tools, resize itself and read the host's theme.
- By default the iframe may load nothing from the network (`connect-src 'none'`), so the simplest view is one
  self-contained HTML file; other origins must be declared in `_meta.ui.csp`.
- A host that doesn't support apps just shows the tool's text result.
- Hosts listed as supporting it: Claude (web and desktop), VS Code GitHub Copilot, Microsoft 365 Copilot,
  Goose, Postman, MCPJam. Claude Code in a terminal can't draw HTML, and the docs don't confirm support
  there, so its users get the text result.
- Helper package `@modelcontextprotocol/ext-apps`: 1.7.x works with `@modelcontextprotocol/sdk` 1.x, which
  this project uses (1.32.2); 2.x needs the SDK's 2.x packages.

## Decision

**1. One read-only tool, `preview_screen { name }`.** It returns the screen as text for the model (the
Markdown outline, like `get_screen`) and as `structuredContent` for the view (`{ name, spec, version }`). Its
`_meta.ui.resourceUri` is `ui://screen-builder/preview.html`. Without a preview file (decision 3) the tool is
not listed.

**2. The view is the builder's live view, built as one HTML file.** The builder gets a second Vite entry,
`preview.html`, built with `vite-plugin-singlefile` into one file with both design systems' renderers and CSS
inlined. It reuses the code `/view/<name>` uses (`Canvas`, `DesignSystemRoot`, the design-system loading),
so the preview matches the canvas and the live view. It takes the spec from the tool result instead of the
dev API, so it needs no server and no network: no `_meta.ui.csp` entries. It reports its height so the host
sizes the frame, and uses the host's theme only for the page around the screen, never for the design
system's components.

**3. The MCP server stays design-system-free.** It serves the built file from a path given with
`--preview <file>` and never imports the builder or an adapter (DESIGN.md §4). `pnpm build:preview` writes
the file; it's a build output, not committed. `agent-docs` mentions the flag.

**4. Pin `@modelcontextprotocol/ext-apps` 1.7.5** for the resource and tool registration on the server and
the `App` class in the view. Moving to 2.x waits for a separate SDK 2 upgrade.

**5. Editing from the preview is out of scope.** The view could call `edit_screen` (ADR 32), but clicking to
edit inside a chat is a second builder. The preview only shows.

## Alternatives considered

- **Embed the live view** (an iframe to `http://localhost:5180/view/<name>`, declared in `frameDomains`):
  little code, but only works while the dev server runs, and web hosts can't reach `localhost`.
- **A screenshot as an image result:** works in every host, including Claude Code, but needs a browser on
  the server side (Playwright) and is a picture, not the real components.
- **A separate preview app** instead of a builder entry: a second copy of the rendering code to keep in step.
- **ext-apps 2.x now:** needs the SDK 2 split packages (`@modelcontextprotocol/server` and others), a larger
  change for every tool.

## Consequences

- The preview shows up in Claude Desktop, claude.ai and the other listed hosts. In Claude Code it is text
  only, so the main agent flow (implementing screens) gains nothing; the preview is for people reviewing
  screens in a chat app.
- The single file is large (React, Mantine, Tailwind output and the shadcn components, likely around 1 MB).
  Hosts state no size limit; the build reports the size.
- The builder gets a second build output, and a test that the built file renders a fixture spec.
- The MCP server's contract tests cover the tool, its `_meta`, the resource's MIME type, and the tool
  missing without `--preview`.
- A screenshot tool for terminal hosts remains possible later, as a separate decision.
