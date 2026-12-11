import { describe, expect, it } from 'vitest';
import { parseStoryFile } from './story-file.ts';

const FILE = './src/Button.stories.tsx';

const CSF3 = `
import { Button } from '@mantine/core';
import type { Meta, StoryObj } from '@storybook/react-vite';

const meta = {
  title: 'Buttons/Button',
  component: Button,
  parameters: { docs: { description: { component: 'Starts an action.' } } },
  args: { children: 'Continue' },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = { args: { variant: 'filled' } };
export const Plain: Story = {};
`;

describe('parseStoryFile', () => {
  it('reads the meta object and story args of a CSF 3 file', () => {
    expect(parseStoryFile(FILE, CSF3, ['Primary', 'Plain'])).toEqual({
      component: 'Button',
      symbol: 'Button',
      title: 'Buttons/Button',
      description: 'Starts an action.',
      subcomponents: [],
      args: { children: 'Continue' },
      stories: { Primary: { variant: 'filled' }, Plain: {} },
      skipped: [],
    });
  });

  it.each([
    ['an inline default export', `export default { component: Button };`],
    ['`as Meta`', `const meta = { component: Button } as Meta; export default meta;`],
    ['a typed constant', `const meta: Meta = { component: Button }; export default meta;`],
    ['parentheses', `export default ({ component: Button });`],
  ])('finds the meta object written as %s', (_case, source) => {
    expect(parseStoryFile(FILE, source, []).component).toBe('Button');
  });

  it('reads parts from meta.subcomponents', () => {
    const source = `export default {
      component: Table,
      subcomponents: { 'Table.Thead': Table.Thead, Tr: Table.Tr, Bad: parts[0] },
    };`;
    const parsed = parseStoryFile(FILE, source, []);
    expect(parsed.subcomponents).toEqual([
      { name: 'TableThead', symbol: 'Table.Thead' },
      { name: 'TableTr', symbol: 'Table.Tr' },
    ]);
    expect(parsed.skipped).toEqual([{ file: FILE, arg: 'subcomponents', reason: 'reference' }]);
  });

  it('names a compound part without its dot', () => {
    const source = `export default { component: Card.Section };`;
    expect(parseStoryFile(FILE, source, [])).toMatchObject({
      component: 'CardSection',
      symbol: 'Card.Section',
    });
  });

  it.each([
    ['a string', `'filled'`, 'filled'],
    ['a template without substitutions', '`filled`', 'filled'],
    ['a number', '2', 2],
    ['a negative number', '-1', -1],
    ['true', 'true', true],
    ['false', 'false', false],
    ['null', 'null', null],
    ['a value with `as const`', `'xl' as const`, 'xl'],
  ])('keeps %s', (_case, value, expected) => {
    const source = `export default { component: Button }; export const S = { args: { a: ${value} } };`;
    expect(parseStoryFile(FILE, source, ['S']).stories).toEqual({ S: { a: expected } });
  });

  it.each([
    ['JSX', '<Title>Hi</Title>', 'jsx'],
    ['a fragment', '<>Hi</>', 'jsx'],
    ['an arrow function', '() => {}', 'function'],
    ['a function expression', 'function () {}', 'function'],
    ['a variable', 'IconPlus', 'reference'],
    ['a member', 'icons.Plus', 'reference'],
    ['an object', `{ x: 1 }`, 'object'],
    ['an array', '[1, 2]', 'array'],
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the story source under test
    ['a template with substitutions', '`${name}!`', 'expression'],
    ['a call', 'fn()', 'expression'],
  ] as const)('skips %s and says why', (_case, value, reason) => {
    const source = `export default { component: Button }; export const S = { args: { a: ${value}, b: 1 } };`;
    const parsed = parseStoryFile(FILE, source, ['S']);
    expect(parsed.stories).toEqual({ S: { b: 1 } });
    expect(parsed.skipped).toEqual([{ file: FILE, story: 'S', arg: 'a', reason }]);
  });

  it('reports skips in meta args without a story', () => {
    const source = `export default { component: Button, args: { onClick: () => {} } };`;
    expect(parseStoryFile(FILE, source, []).skipped).toEqual([
      { file: FILE, arg: 'onClick', reason: 'function' },
    ]);
  });

  it.each([
    ['a spread', `{ ...base, b: 1 }`, { file: FILE, story: 'S', reason: 'spread' }],
    ['a computed key', `{ [key]: 1, b: 1 }`, { file: FILE, story: 'S', reason: 'computed-key' }],
    [
      'a shorthand',
      `{ label, b: 1 }`,
      { file: FILE, story: 'S', arg: 'label', reason: 'reference' },
    ],
    [
      'a method',
      `{ onClick() {}, b: 1 }`,
      { file: FILE, story: 'S', arg: 'onClick', reason: 'function' },
    ],
  ])('skips %s in args', (_case, args, skip) => {
    const source = `export default { component: Button }; export const S = { args: ${args} };`;
    const parsed = parseStoryFile(FILE, source, ['S']);
    expect(parsed.stories).toEqual({ S: { b: 1 } });
    expect(parsed.skipped).toEqual([skip]);
  });

  it('skips a story that is not an object literal', () => {
    const source = `export default { component: Button }; export const S = Template.bind({});`;
    expect(parseStoryFile(FILE, source, ['S'])).toMatchObject({
      stories: {},
      skipped: [{ file: FILE, story: 'S', reason: 'not-an-object' }],
    });
  });

  it('reports a listed story the file does not export', () => {
    const source = `export default { component: Button };`;
    expect(parseStoryFile(FILE, source, ['Gone']).skipped).toEqual([
      { file: FILE, story: 'Gone', reason: 'not-found' },
    ]);
  });

  it('ignores exports the index does not list', () => {
    const source = `export default { component: Button }; export const helper = () => null;`;
    expect(parseStoryFile(FILE, source, [])).toMatchObject({ stories: {}, skipped: [] });
  });

  it('reports a file without a meta object', () => {
    expect(parseStoryFile(FILE, `export const S = {};`, ['S'])).toEqual({
      subcomponents: [],
      args: {},
      stories: {},
      skipped: [{ file: FILE, reason: 'no-meta' }],
    });
  });

  it('reports a meta object without a component', () => {
    const parsed = parseStoryFile(FILE, `export default { title: 'Intro' };`, []);
    expect(parsed.component).toBeUndefined();
    expect(parsed.skipped).toEqual([{ file: FILE, reason: 'no-component' }]);
  });
});
