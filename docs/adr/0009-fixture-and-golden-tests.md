# 9. Fixtures and golden files are the main tests

Status: accepted · Date: 2026-12-09

## Context

The extractor's behaviour depends on TypeScript constructs. Testing only against a real design system covers whatever that system happens to use, and failures are hard to read.

## Decision

Vitest. One tiny fixture per TypeScript construct with a golden IR file. Golden tests for normalization, curation and emitters. One real-output snapshot per adapter to catch upstream changes. Table-driven validator tests.

## Alternatives considered

Real design system snapshots only. Unit tests per internal function (brittle under refactoring).

## Consequences

Every edge case v0 hit (open unions, generics with defaults, template literals, callbacks) becomes a named fixture. Golden updates are deliberate, reviewed changes.
