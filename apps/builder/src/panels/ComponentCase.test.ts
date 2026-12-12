import { describe, expect, it } from 'vitest';
import { catalog } from '../catalog.ts';
import { monograms } from './ComponentCase.tsx';

describe('monograms', () => {
  const cases: [string, readonly string[], Record<string, string>][] = [
    ['one word: its first two letters', ['Button', 'Badge'], { Button: 'Bu', Badge: 'Ba' }],
    ['two words: their initials', ['PasswordInput', 'Title'], { PasswordInput: 'PI', Title: 'Ti' }],
    [
      'a part drops its parent prefix',
      ['Table', 'TableTbody', 'TableTd', 'TableTh', 'TableThead', 'TableTr', 'Card', 'CardSection'],
      {
        Table: 'Ta',
        TableTbody: 'Tb',
        TableTd: 'Td',
        TableTh: 'Th',
        TableThead: 'Te',
        TableTr: 'Tr',
        Card: 'Ca',
        CardSection: 'Se',
      },
    ],
  ];

  it.each(cases)('%s', (_title, names, expected) => {
    expect(Object.fromEntries(monograms(names))).toEqual(expected);
  });

  it('gives every component in the catalog its own pair', () => {
    const pairs = [...monograms(Object.keys(catalog.components)).values()];
    expect(new Set(pairs).size).toBe(pairs.length);
  });
});
