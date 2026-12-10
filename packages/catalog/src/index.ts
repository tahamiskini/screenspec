export type {
  Catalog,
  ComponentDef,
  ComponentOrigin,
  Containment,
  DesignSystemId,
  Example,
  Literal,
  ObjectField,
  OpaqueReason,
  PropDef,
  PropDefault,
  PropOrigin,
  SlotAccepts,
  SlotDef,
  TypeKind,
  TypeNode,
  TypeNodeOf,
} from './ir.ts';
export { IR_VERSION } from './ir.ts';
export type { TypeHandlers } from './match-type.ts';
export { matchType } from './match-type.ts';
export type { Result } from './result.ts';
export { err, ok } from './result.ts';
