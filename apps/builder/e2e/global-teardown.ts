import { rmSync } from 'node:fs';

/** Removes the temporary screens folder the config created. */
export default function globalTeardown() {
  const dir = process.env.E2E_SCREENS_DIR;
  if (dir) rmSync(dir, { recursive: true, force: true });
}
