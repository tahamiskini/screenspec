import type { Spec } from '@screen-builder/spec';

/** A message about an action, tied to the spec it was true for. */
export interface ActionStatus {
  text: string;
  error?: boolean;
  spec: Spec;
}

/** The toolbar's status text: the action message while its spec is current, else the saved state. */
export function statusLabel(
  status: ActionStatus | undefined,
  currentSpec: Spec,
  dirty: boolean,
  screenName: string,
): { text: string; error?: boolean } {
  if (status && status.spec === currentSpec) {
    return status.error ? { text: status.text, error: true } : { text: status.text };
  }
  if (dirty) {
    return { text: 'Unsaved changes' };
  }
  return { text: screenName ? 'All changes saved' : 'Not saved yet' };
}
