# 20. Saved screens are JSON files in `screens/`

Status: accepted · Date: 2026-12-10

## Context

The builder saves screens, and the MCP server must read them. Options are browser storage, a database, or files.

## Decision

Screens are saved as `screens/<name>.screen.json`. A `screens-store` package reads, writes and lists them, and is used by both a small middleware in the builder's Vite dev server (`GET/PUT /api/screens`) and the MCP server. Names must match `^[a-z0-9][a-z0-9-]{0,63}$`. Files are written with stable key order. Saving validates the screen and returns issues, but doesn't block drafts.

## Alternatives considered

Browser `localStorage` (no server, but MCP can't read it without an export step). A database (setup with no benefit for one user).

## Consequences

Screens appear in git diffs and code review, and MCP reads them with no sync step. The builder needs its dev server to save, so a hosted public demo can only show read-only views. There's no auth, so the builder isn't run as a public server.
