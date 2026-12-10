# 22. Screens export to Markdown and TSX, and render live without code

Status: accepted · Date: 2026-12-10

## Context

A saved spec can become a running screen three ways: render the JSON at runtime, convert it to code with a deterministic generator, or have an AI agent write code that fits an existing app. Each is good at different things. The brief asks for a Markdown export readable by humans and agents.

## Decision

All three, sharing one spec and one component map:

- **Live view:** `/view/<screen>` in the builder renders the saved JSON read-only with real components.
- **Exports**, as pure functions in `spec`: Markdown (brief), TSX (deterministic, real imports, CSS grid for the layout), and JSON. JSON Schema per component comes from the catalog.
- **MCP** for the agent handoff, which adds data, events and routing that a generator can't know.

## Alternatives considered

MCP only (no code without an agent). Live rendering only, as metadata-driven UI (logic and data have to be encoded in JSON, which turns into a weaker programming language).

## Consequences

The TSX export must compile: exported fixtures are checked with `tsc` against Mantine. `get_screen` can return any format. The README explains when to use each path.
