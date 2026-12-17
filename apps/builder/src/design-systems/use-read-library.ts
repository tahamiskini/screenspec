import type { Dispatch } from 'react';
import { useInspectLibrary, useLinkLibrary } from '../design-systems-queries.ts';
import type { WizardAction } from './use-wizard.ts';

/**
 * Reads the library folder: `link` (what package it is), then `inspect` (its exports). The answer goes into
 * the wizard's state; nothing is written. Returns whether the read worked, so Next knows to go on.
 */
export function useReadLibrary(dispatch: Dispatch<WizardAction>) {
  const link = useLinkLibrary();
  const inspect = useInspectLibrary();

  async function read(name: string, path: string): Promise<boolean> {
    try {
      const linked = await link.mutateAsync({ name, path });
      const inspection = await inspect.mutateAsync({ name, path });
      dispatch({ type: 'found', found: { link: linked, inspection, name, path } });
      return true;
    } catch {
      // The failure is on the mutations, which the step shows.
      return false;
    }
  }

  return {
    read,
    pending: link.isPending || inspect.isPending,
    error: (link.error ?? inspect.error)?.message,
  };
}
