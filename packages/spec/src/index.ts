import { IR_VERSION } from '@screen-builder/catalog';

/** The catalog IR version this spec package was written against. */
export const SUPPORTED_IR_VERSION = IR_VERSION;

export { applyCommandChecked } from './apply-checked.ts';
export type { StackGap } from './builtins.ts';
export {
  BUILTIN_COMPONENTS,
  componentDef,
  componentLabel,
  describeStack,
  isBuiltinName,
  STACK,
  STACK_DEF,
  STACK_GAPS,
  stackSettings,
  withBuiltins,
} from './builtins.ts';
export { catalogImports, catalogStack, componentImport } from './catalog-imports.ts';
export { checkShape, isSpecShape } from './check-shape.ts';
export { acceptsValue, allowedValues } from './check-value.ts';
export type { Command } from './commands.ts';
export { applyCommand, createSpec } from './commands.ts';
export type { ExampleIssue } from './examples.ts';
export { checkExamples } from './examples.ts';
export { toMarkdown } from './export-markdown.ts';
export type { JsonSchema } from './export-schema.ts';
export { toJsonSchema } from './export-schema.ts';
export type { ImportTable } from './export-tsx.ts';
export { toTsx } from './export-tsx.ts';
export type { FilledIds } from './fill-ids.ts';
export { fillNodeIds } from './fill-ids.ts';
export type { IssueCode, SpecIssue } from './issues.ts';
export type { Layout } from './layouts.ts';
export { LAYOUTS, regionSpacing } from './layouts.ts';
export type { Placement, PlacementProblem } from './placement.ts';
export { placementAt, placementProblems } from './placement.ts';
export { closest, editDistance } from './suggest.ts';
export type { Container, FoundNode } from './tree.ts';
export {
  findNode,
  insertItem,
  moveNode,
  nextNodeId,
  removeNode,
  shiftNode,
  updateContainer,
  updateNode,
} from './tree.ts';
export type { PropValue, SlotItem, Spec, SpecNode } from './types.ts';
export { isNode, SPEC_VERSION } from './types.ts';
export { validate } from './validate.ts';
export type { SpecVisitor, WalkContext } from './walk.ts';
export { walkSpec } from './walk.ts';
