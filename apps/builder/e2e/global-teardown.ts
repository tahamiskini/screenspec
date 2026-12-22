import { rmSync } from 'node:fs';
import { cleanUpE2eDesignSystem } from './e2e-design-system.ts';

/** Removes the temporary screens folder the config created, and what the wizard test wrote to the repository. */
export default function globalTeardown() {
  const dir = process.env.E2E_SCREENS_DIR;
  if (dir) rmSync(dir, { recursive: true, force: true });
  // The user configuration with the test registry's token
  const npmHome = process.env.E2E_NPM_HOME;
  if (npmHome) rmSync(npmHome, { recursive: true, force: true });
  cleanUpE2eDesignSystem();
}
