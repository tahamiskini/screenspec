import { DesignSystemsPage } from './DesignSystemsPage.tsx';
import { EditPage } from './EditPage.tsx';
import { DESIGN_SYSTEMS_PATH } from './paths.ts';
import { WizardPage } from './WizardPage.tsx';

/** `/design-systems` is the list, `/design-systems/new` the wizard and `/design-systems/<name>` the edit page. */
export function DesignSystemsRoute({ pathname }: { pathname: string }) {
  const segment = DESIGN_SYSTEMS_PATH.exec(pathname)?.[1];
  if (segment === undefined) return <DesignSystemsPage />;
  if (segment === 'new') return <WizardPage />;
  // Keyed by name, so going from one design system to another starts the page afresh
  return <EditPage key={segment} name={decodeURIComponent(segment)} />;
}
