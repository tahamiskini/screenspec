/** The label of the platform's command key: Cmd on Apple devices, Ctrl elsewhere. Matches the `mod` of hotkey libraries. */
export const MOD_KEY =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';
