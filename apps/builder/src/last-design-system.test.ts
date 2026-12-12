import { describe, expect, it } from 'vitest';
import {
  defaultChoice,
  LAST_DESIGN_SYSTEM_KEY,
  readLastDesignSystem,
  writeLastDesignSystem,
} from './last-design-system.ts';

const choices = ['acme@1.0.0', 'mantine@9.9.0'];

describe('defaultChoice', () => {
  it.each([
    ['the last used design system', 'mantine', 'mantine@9.9.0'],
    ['the first one when nothing was used', undefined, 'acme@1.0.0'],
    ['the first one when the last used is gone', 'removed', 'acme@1.0.0'],
  ])('is %s', (_label, last, expected) => {
    expect(defaultChoice(choices, last)).toBe(expected);
  });

  it('is nothing without choices', () => {
    expect(defaultChoice([], 'mantine')).toBeUndefined();
  });
});

describe('the saved design system', () => {
  it('is read back, and is undefined when storage is empty or refuses', () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => void values.set(key, value),
    };
    expect(readLastDesignSystem(storage)).toBeUndefined();
    writeLastDesignSystem('acme', storage);
    expect(values.get(LAST_DESIGN_SYSTEM_KEY)).toBe('acme');
    expect(readLastDesignSystem(storage)).toBe('acme');

    const blocked = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readLastDesignSystem(blocked)).toBeUndefined();
    expect(() => writeLastDesignSystem('acme', blocked)).not.toThrow();
  });
});
