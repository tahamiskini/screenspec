# 7. A design-system-neutral IR, with emitters for each output

Status: accepted · Date: 2026-12-09

## Context

v0 went straight from TypeScript types to JSON Schema. Docs, validation errors and future UI forms would each have had to read the schema back.

## Decision

Adapters produce a small IR (`string`, `enum{values, open}`, `node`, `object`, `array`, `union`, `ref`, `opaque{reason}`, ...). JSON Schema, catalog JSON and Markdown docs are separate pure emitters. Nothing is dropped silently: unmappable types become `opaque` with a reason and the original TypeScript text.

## Alternatives considered

Adapters emit JSON Schema directly (fewer layers, but every adapter re-implements schema details).

## Consequences

One more format to maintain. In exchange, every output and the validator work from the same model, and a new output is a new emitter.
