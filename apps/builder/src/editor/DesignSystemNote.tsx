import { useDesignSystem } from '../design-system-context.tsx';
import { parseDesignSystemId } from '../design-system-source.ts';
import { withCode } from '../panels/inline-code.tsx';
import { Alert } from '../ui/alert.tsx';

/**
 * Above the canvas when the screen is pinned to an older catalog than the installed design system (ADR 13
 * and 27): it opens and edits normally, and the note says how to see what a move would break.
 */
export function DesignSystemNote() {
  const { id, installedVersion } = useDesignSystem();
  const { name, version } = parseDesignSystemId(id);
  if (version === installedVersion) return null;
  return (
    <Alert role="note" className="mx-7 mt-3 mb-0 py-2">
      <p className="m-0">
        Pinned to {version}, shown with {installedVersion}. To check what moving to{' '}
        {installedVersion} would change, run{' '}
        {withCode(`\`pnpm cli diff ${name}@${version} ${name}@${installedVersion}\``)}
      </p>
    </Alert>
  );
}
