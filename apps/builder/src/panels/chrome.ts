/** Class names that give Mantine inputs the builder's look (see "Fields" in builder.css). */
export const fieldClassNames = {
  label: 'field-label',
  description: 'field-description',
  input: 'field-input',
  error: 'field-error',
  section: 'field-section',
  dropdown: 'menu-dropdown',
  option: 'menu-option',
} as const;

/** Class names for dropdowns that open in a portal, outside the panels that carry the builder's variables. */
export const dropdownClassNames = {
  dropdown: 'menu-dropdown',
  option: 'menu-option',
  item: 'menu-option',
} as const;

/** The outlined button used in the toolbar, the panels and the error fallbacks. */
export const outlineButton = { root: 'outline-btn' } as const;

/** An outlined button whose text hides on narrow windows, leaving the icon (its `aria-label` names it). */
export const collapsibleButton = {
  root: 'outline-btn tb-collapsible',
  label: 'tb-collapsible-label',
} as const;
