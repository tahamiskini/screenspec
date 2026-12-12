/**
 * The ids the end-to-end tests may look elements up by, for what a role and accessible name can't reach.
 * Set on an element as `data-e2e`; JSX accepts only these, and `getByE2e` in e2e/smoke.spec.ts takes only these.
 */
export type E2eId =
  | 'toolbar:status'
  | `case-row:${string}`
  /** Our wrapper (or bare node element) around a canvas node, by its component name. */
  | `node:${string}`;

declare module 'react' {
  interface HTMLAttributes<T> {
    'data-e2e'?: E2eId;
  }
}
