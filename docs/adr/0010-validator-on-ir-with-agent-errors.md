# 10. Validate on the IR and return agent-shaped errors

Status: accepted · Date: 2026-12-09

## Context

The agent reads the errors and must fix its spec from them. Ajv's errors for `anyOf` and `additionalProperties` are noisy and don't say what would have been valid.

## Decision

The validator walks the spec against the curated IR and returns every issue as `{ path, code, message, got, allowed, suggestion }`. JSON Schema is still emitted for other tools, and a differential test checks that Ajv and the validator agree on the fixtures, except for containment rules.

## Alternatives considered

Ajv on the emitted schema (standard, but a translation layer would be needed anyway).

## Consequences

Two validators exist, held together by the differential test. Containment rules are only enforced by our validator.
