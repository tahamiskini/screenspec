/** The step of adding a design system that a check belongs to, in the order they run. */
export type CheckStage =
  | 'discovery'
  | 'types'
  | 'curation'
  | 'import'
  | 'catalog'
  | 'export'
  | 'stack'
  | 'render';

/** `warn` is worth reading but doesn't stop a design system from being saved. */
export type CheckStatus = 'pass' | 'fail' | 'warn';

/** One line of the check list for a design system, with what to do about it when it isn't a pass. */
export interface CheckResult {
  readonly stage: CheckStage;
  /** The catalog component the result is about, when it is about one. */
  readonly component?: string;
  readonly status: CheckStatus;
  readonly message: string;
  /** What the person should do, for a `fail` or `warn`. */
  readonly fix?: string;
}
