# 6. MCP v1 serves saved screens, the catalog and validation

Status: accepted · Date: 2026-12-09 · Revised: 2026-12-10

## Context

The brief asks for an MCP server that exposes the screens, so agents can read, validate and implement them. Agents also need exact component facts while they write code. Revision 1 served only the catalog and validation.

## Decision

Five read-only tools: `list_screens`, `get_screen` (JSON, Markdown or TSX), `list_components`, `get_component`, `validate_spec`. Screens are written only by the builder in v1. The agent writes the final code.

## Alternatives considered

Catalog and validation only (revision 1: misses the handoff). Add `save_screen` so agents can create screens (two writers to one folder, and not in the brief). Only screens, no catalog tools (the agent would guess props for anything it changes).

## Consequences

`mcp-server` depends on `screens-store` for file access, but still not on `typescript`. `save_screen` is a v2 candidate and would reuse the builder's edit operations.
