/** One problem found in a spec, written so a person or an agent can fix it in one try. */
export interface SpecIssue {
  /** Where the problem is, e.g. "regions.main[0].slots.children[1].props.variant". */
  readonly path: string;
  /** The node's id, when it has one, so the builder can highlight it. */
  readonly nodeId?: string;
  readonly code: IssueCode;
  /** One sentence. */
  readonly message: string;
  readonly got?: unknown;
  readonly allowed?: readonly unknown[];
  /** A likely fix, e.g. `did you mean "filled"?`. */
  readonly suggestion?: string;
}

export type IssueCode =
  | 'invalid_shape'
  | 'catalog_mismatch'
  | 'unknown_layout'
  | 'unknown_region'
  | 'duplicate_id'
  | 'unknown_component'
  | 'unknown_prop'
  | 'invalid_value'
  | 'opaque_prop'
  | 'missing_required_prop'
  | 'unknown_slot'
  | 'missing_required_slot'
  | 'slot_not_multiple'
  | 'text_not_allowed'
  | 'invalid_child'
  | 'invalid_parent';
