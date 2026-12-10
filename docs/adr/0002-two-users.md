# 2. Two users: people in the builder, AI agents through MCP

Status: accepted · Date: 2026-12-09 · Revised: 2026-12-10

## Context

The project brief asks for a builder that lets PMs and UX designers assemble screens, and an MCP server that lets AI coding agents implement them. Revision 1 of this record put agents first and moved the builder to v2, which left the brief's main deliverable out.

## Decision

v1 serves two users. **People** (PMs, UX designers) build and save screens in the builder. **AI coding agents** read saved screens, look up components and validate their work through MCP. Error messages are written so both can act on them.

## Alternatives considered

Agents only, builder in v2 (revision 1: strong engine, but doesn't match the brief and is hard to demo). People only, no MCP (loses the handoff the brief asks for).

## Consequences

The builder is in v1 (ADR 17). The accuracy harness moves to v2 (ADR 14). The spec format must work for editing (node ids, layouts) and for agents (validation without ids).
