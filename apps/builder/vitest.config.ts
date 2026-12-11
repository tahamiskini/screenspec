import { configDefaults, defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

export default mergeConfig(
  viteConfig,
  defineConfig({
    // `e2e/` holds Playwright specs, which Vitest must not run.
    test: { exclude: [...configDefaults.exclude, 'e2e/**'] },
  }),
);
