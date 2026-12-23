import { expect, it } from 'vitest';
import { type InlineSetting, isInline } from './inline.ts';

it.each<[string, InlineSetting | undefined, Record<string, unknown> | undefined, boolean]>([
  ['nothing said', undefined, {}, false],
  ['always', true, undefined, true],
  ['never', false, {}, false],
  ['unless a prop, which is absent', { unless: 'fullWidth' }, {}, true],
  ['unless a prop, which is off', { unless: 'fullWidth' }, { fullWidth: false }, true],
  ['unless a prop, which is on', { unless: 'fullWidth' }, { fullWidth: true }, false],
  ['a function of the props', (props) => props.size === 'sm', { size: 'sm' }, true],
])('isInline: %s', (_case, inline, props, expected) => {
  expect(isInline(inline, props)).toBe(expected);
});
