import type { TypeKind, TypeNode, TypeNodeOf } from './ir.ts';

/** One handler per type kind. Leaving a kind out is a compile error. */
export type TypeHandlers<R> = { readonly [K in TypeKind]: (node: TypeNodeOf<K>) => R };

/** Calls the handler for the node's kind. */
export function matchType<R>(node: TypeNode, handlers: TypeHandlers<R>): R {
  const handler = handlers[node.kind] as (node: TypeNode) => R;
  return handler(node);
}
