/** The parts of the store that are safe to load in a browser: names and types, no file access. */
export { checkName } from './screens.ts';
export type { SavedScreen, ScreenSummary, StoreError } from './store.ts';
export { SCREEN_NAME } from './store.ts';
