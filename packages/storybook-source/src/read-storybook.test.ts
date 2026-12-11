import { describe, expect, it } from 'vitest';
import type { IndexStory } from './index-json.ts';
import { categoryOf, readStorybook } from './read-storybook.ts';

const BUTTON = './src/Button.stories.tsx';
const BUTTON_MORE = './src/ButtonMore.stories.tsx';
const SECTION = './src/CardSection.stories.tsx';
const INTRO = './src/Intro.stories.tsx';

const story = (
  importPath: string,
  title: string,
  exportName: string,
  name = exportName,
): IndexStory => ({
  id: `${title.toLowerCase().replaceAll('/', '-')}--${exportName.toLowerCase()}`,
  title,
  name,
  importPath,
  exportName,
  tags: [],
});

const FILES = {
  [BUTTON]: `
    const meta = {
      component: Button,
      parameters: { docs: { description: { component: 'Starts an action.' } } },
      args: { children: 'Continue', size: 'sm' },
    } satisfies Meta<typeof Button>;
    export default meta;
    export const Filled = { args: { variant: 'filled' } };
    export const FullWidth = { args: { fullWidth: true, size: 'md', onClick: () => {} } };
  `,
  [BUTTON_MORE]: `
    export default { component: Button };
    export const Light = { args: { variant: 'light' } };
  `,
  [SECTION]: `
    export default { component: Card.Section };
    export const Basic = {};
  `,
  [INTRO]: `export default { title: 'Intro' }; export const Welcome = {};`,
};

describe('readStorybook', () => {
  it('turns stories into components with categories, descriptions and examples', () => {
    const stories = [
      story(BUTTON, 'Buttons/Button', 'Filled'),
      story(BUTTON, 'Buttons/Button', 'FullWidth', 'Full Width'),
      story(SECTION, 'Containers/Card/Section', 'Basic'),
      story(INTRO, 'Intro', 'Welcome'),
      story(BUTTON_MORE, 'Buttons/Button more', 'Light'),
    ];
    expect(readStorybook(stories, FILES)).toEqual({
      ok: true,
      value: {
        components: [
          {
            name: 'Button',
            symbol: 'Button',
            category: 'Buttons',
            description: 'Starts an action.',
            story: 'buttons-button--filled',
            files: [BUTTON, BUTTON_MORE],
            examples: [
              {
                name: 'Filled',
                story: 'buttons-button--filled',
                args: { children: 'Continue', size: 'sm', variant: 'filled' },
              },
              {
                name: 'Full Width',
                story: 'buttons-button--fullwidth',
                args: { children: 'Continue', size: 'md', fullWidth: true },
              },
              {
                name: 'Light',
                story: 'buttons-button more--light',
                args: { variant: 'light' },
              },
            ],
          },
          {
            name: 'CardSection',
            symbol: 'Card.Section',
            category: 'Containers/Card',
            story: 'containers-card-section--basic',
            files: [SECTION],
            examples: [{ name: 'Basic', story: 'containers-card-section--basic', args: {} }],
          },
        ],
        skipped: [
          { file: BUTTON, story: 'FullWidth', arg: 'onClick', reason: 'function' },
          { file: INTRO, reason: 'no-component' },
        ],
      },
    });
  });

  it('fails when a story file is not provided', () => {
    expect(readStorybook([story('./missing.stories.tsx', 'A/B', 'C')], {})).toEqual({
      ok: false,
      error: 'Story file not provided: ./missing.stories.tsx',
    });
  });
});

describe('readStorybook with subcomponents', () => {
  it('gives parts the category and story of their parent, and merges a part with its own stories', () => {
    const TABLE = './src/Table.stories.tsx';
    const ROW = './src/TableTr.stories.tsx';
    const files = {
      [TABLE]: `export default { component: Table, subcomponents: { Tr: Table.Tr } };
        export const Basic = {};`,
      [ROW]: `export default {
          component: Table.Tr,
          parameters: { docs: { description: { component: 'A row.' } } },
        };
        export const Plain = {};`,
    };
    const result = readStorybook(
      [story(TABLE, 'Data/Table', 'Basic'), story(ROW, 'Data/Table row', 'Plain')],
      files,
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.value.components.map((c) => [c.name, c.category, c.story, c.files])).toEqual([
      ['Table', 'Data', 'data-table--basic', [TABLE]],
      ['TableTr', 'Data', 'data-table--basic', [TABLE, ROW]],
    ]);
    expect(result.value.components[1]).toMatchObject({
      symbol: 'Table.Tr',
      description: 'A row.',
      examples: [{ name: 'Plain', story: 'data-table row--plain', args: {} }],
    });
  });
});

describe('categoryOf', () => {
  it.each([
    ['Inputs/Button', 'Inputs'],
    ['Forms/Inputs/TextInput', 'Forms/Inputs'],
    [' Inputs / Button ', 'Inputs'],
    ['Button', undefined],
  ])('%s → %s', (title, category) => {
    expect(categoryOf(title)).toBe(category);
  });
});
