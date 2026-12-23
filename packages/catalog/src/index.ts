export type { BuildResult } from './build.ts';
export { buildCatalog, goldenStringify, stableStringify } from './build.ts';
export type { CheckResult, CheckStage, CheckStatus } from './check-result.ts';
export type {
  ComponentMap,
  ComponentMapEntry,
  ImportRef,
  StackElement,
  StackEmitter,
  StackSettings,
  StarterContent,
  StarterItem,
} from './component-map.ts';
export type { CurationReport, CurationResult, UnusedRule } from './curate.ts';
export { curate } from './curate.ts';
export type {
  ComponentOverride,
  Curation,
  FromStorybook,
  PropRules,
  ResolvedCuration,
} from './curation.ts';
export { defineCuration } from './curation.ts';
export type {
  ComponentEntry,
  CurationFile,
  DesignSystemFile,
  FolderSource,
  GitSource,
  ImportSpec,
  NpmSource,
  SpacingFile,
  ThemeFile,
} from './design-system-file.ts';
export type { CatalogDiff, ComponentChange, ComponentDiff } from './diff.ts';
export { describeChange, diffCatalogs, formatCatalogDiff, isEmptyDiff } from './diff.ts';
export type { ComponentDocs, DocsExample, ResolvedComponents } from './enrich.ts';
export { addExamples, enrich, resolveComponents } from './enrich.ts';
export type { InlineSetting } from './inline.ts';
export { isInline } from './inline.ts';
export type {
  Catalog,
  ComponentDef,
  ComponentOrigin,
  Containment,
  DesignSystemId,
  Example,
  InlineRule,
  Literal,
  ObjectField,
  OpaqueReason,
  PropDef,
  PropDefault,
  PropOrigin,
  SlotAccepts,
  SlotDef,
  StackTemplate,
  TypeKind,
  TypeNode,
  TypeNodeOf,
} from './ir.ts';
export { IR_VERSION } from './ir.ts';
export type { TypeHandlers } from './match-type.ts';
export { matchType } from './match-type.ts';
export { normalize } from './normalize.ts';
export type { Result } from './result.ts';
export { err, ok } from './result.ts';
export type { DesignSystemSource } from './source.ts';
export { growChildStyle, templateStack } from './stack-template.ts';
export { summarize, typeText } from './summarize.ts';
