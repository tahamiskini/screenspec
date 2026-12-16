import { describe, expect, it } from 'vitest';
import { globToRegExp } from './glob.ts';

describe('globToRegExp', () => {
  it.each<[string, string, boolean]>([
    ['data-*', 'data-testid', true],
    ['data-*', 'data-', true],
    ['data-*', 'xdata-testid', false],
    ['data-*', 'data', false],
    ['on*Capture', 'onClickCapture', true],
    ['on*Capture', 'onCapture', true],
    ['on*Capture', 'onClick', false],
    ['on*Capture', 'onClickCaptured', false],
    ['aria-?', 'aria-x', true],
    ['aria-?', 'aria-xy', false],
    ['aria-?', 'aria-', false],
    ['a.b', 'a.b', true],
    ['a.b', 'axb', false],
    ['a+b', 'a+b', true],
    ['a+b', 'aab', false],
    ['(x)', '(x)', true],
    ['x[0]', 'x[0]', true],
    ['x[0]', 'x0', false],
    ['$ref|other', '$ref|other', true],
    ['$ref|other', 'other', false],
    ['back\\slash', 'back\\slash', true],
    ['className', 'className', true],
    ['className', 'classNames', false],
  ])('%s matches %s: %s', (glob, name, expected) => {
    expect(globToRegExp(glob).test(name)).toBe(expected);
  });

  it('is anchored at both ends', () => {
    expect(globToRegExp('on*').source).toBe('^on.*$');
  });
});
