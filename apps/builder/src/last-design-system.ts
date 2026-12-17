/** Where the design system of the last new or opened screen is kept: a view setting of this browser. */
export const LAST_DESIGN_SYSTEM_KEY = 'screen-builder:design-system';

/** The saved design system name (e.g. "orbit"), or undefined when there is none or storage is unavailable. */
export function readLastDesignSystem(
  storage: Pick<Storage, 'getItem'> | undefined = browserStorage(),
): string | undefined {
  try {
    return storage?.getItem(LAST_DESIGN_SYSTEM_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Keeps the name. A browser that refuses storage just forgets it at the next start. */
export function writeLastDesignSystem(
  name: string,
  storage: Pick<Storage, 'setItem'> | undefined = browserStorage(),
): void {
  try {
    storage?.setItem(LAST_DESIGN_SYSTEM_KEY, name);
  } catch {
    // Storage is full or blocked: the choice only lasts for this session.
  }
}

function browserStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

/**
 * The catalog to start a new screen from by default: the last used design system's, else the first one.
 * `choices` are catalog ids (`name@version`), one per design system.
 */
export function defaultChoice(
  choices: readonly string[],
  last: string | undefined,
): string | undefined {
  return choices.find((id) => id.slice(0, id.lastIndexOf('@')) === last) ?? choices[0];
}
