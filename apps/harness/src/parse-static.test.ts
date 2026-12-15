import { describe, expect, it } from 'vitest';
import { isUnknownItem, type ParsedItem, parseScreenTsx } from './index.ts';
import { mantine, shadcn, type TestDesignSystem } from './testing/design-systems.ts';

/** An item as one line: `Badge{"color":"green"}("Active")`, strings quoted, unreadable code as `?`. */
function outline(item: ParsedItem): string {
  if (typeof item === 'string') return JSON.stringify(item);
  if (isUnknownItem(item)) return '?';
  const props = Object.keys(item.props).length > 0 ? JSON.stringify(item.props) : '';
  const unknown = item.unknownProps.length > 0 ? `!${item.unknownProps.join(',')}` : '';
  const gap = item.gapPx === undefined ? '' : `~gap${item.gapPx}`;
  const slots = Object.entries(item.slots)
    .map(
      ([slot, items]) =>
        `${slot === 'children' ? '' : `${slot}=`}(${items.map(outline).join(' ')})`,
    )
    .join('');
  return `${item.component}${props}${unknown}${gap}${slots}`;
}

function parse(source: string, design: TestDesignSystem = mantine, region = ''): string {
  const { screen, issues } = parseScreenTsx(source, design);
  expect(issues).toEqual([]);
  return (screen.regions[region] ?? []).map(outline).join(' ');
}

const core = (names: string, body: string, before = '') =>
  `import { ${names} } from '@mantine/core';\n${before}\nexport function Screen() { return (${body}); }`;

interface Case {
  name: string;
  source: string;
  expected: string;
}

describe('local constants', () => {
  it.each<Case>([
    {
      name: 'a string as slot content and as a prop',
      source: core(
        'Title, Text',
        '<><Title order={2}>{title}</Title><Text size={size}>{`Hi $' + '{title}!`}</Text></>',
        "const title = 'Welcome';\nconst size = 'sm';",
      ),
      expected: 'Title{"order":2}("Welcome") Text{"size":"sm"}("Hi Welcome!")',
    },
    {
      name: 'an array behind as const, and an object behind satisfies',
      source: core(
        'Select',
        '<Select data={roles} comboboxProps={opts} />',
        "const roles = ['a', 'b'] as const;\nconst opts = { withinPortal: false } satisfies object;",
      ),
      expected: 'Select{"data":["a","b"],"comboboxProps":{"withinPortal":false}}',
    },
    {
      name: 'member and index access into a constant',
      source: core(
        'Select, Text',
        '<><Select data={cfg.roles} defaultValue={cfg.roles[1]} /><Text>{cfg.owner.name}</Text></>',
        "const cfg = { roles: ['a', 'b'], owner: { name: 'Ada' } };",
      ),
      expected: 'Select{"data":["a","b"],"defaultValue":"b"} Text("Ada")',
    },
    {
      name: 'a constant declared inside the screen function, after an earlier one',
      source: `import { Text } from '@mantine/core';
export function Screen() {
  const first = 'Ada';
  const full = first + ' Lovelace';
  return <Text>{full}</Text>;
}`,
      expected: 'Text("Ada Lovelace")',
    },
    {
      name: 'a number as text',
      source: core('Text', '<Text>{count}%</Text>', 'const count = 72;'),
      expected: 'Text("72%")',
    },
    {
      name: 'let, calls and hooks stay unknown',
      source: `import { Text, Select } from '@mantine/core';
let mutable = 'x';
const computed = compute();
export function Screen() {
  const value = useMemo(() => 'a', []);
  return <><Text>{mutable}</Text><Text>{computed}</Text><Select data={[value]} /></>;
}`,
      expected: 'Text(?) Text(?) Select!data',
    },
    {
      name: 'a name that is not declared, such as an imported value',
      source: `import { Text } from '@mantine/core';
import { title } from './strings';
export function Screen() { return <Text>{title}</Text>; }`,
      expected: 'Text(?)',
    },
  ])('$name', ({ source, expected }) => {
    expect(parse(source)).toBe(expected);
  });
});

describe('useState initial values', () => {
  const rows = "{ name: 'Ada' }, { name: 'Alan' }";
  const list = '{rows.map((r) => <Text key={r.name}>{r.name}</Text>)}';
  it.each<Case>([
    {
      name: 'the state array is unrolled by .map',
      source: core('Text', `<>${list}</>`, `const initial = [${rows}];`).replace(
        'export function Screen() {',
        'export function Screen() {\n  const [rows, setRows] = useState(initial);',
      ),
      expected: 'Text("Ada") Text("Alan")',
    },
    {
      name: 'a type argument and an inline array',
      source: core('Text', `<>${list}</>`).replace(
        'export function Screen() {',
        `export function Screen() {\n  const [rows, setRows] = useState<{ name: string }[]>([${rows}]);`,
      ),
      expected: 'Text("Ada") Text("Alan")',
    },
    {
      name: 'React.useState with a string, used as a prop',
      source: core('Text', '<Text size={size}>{size}</Text>').replace(
        'export function Screen() {',
        "export function Screen() {\n  const [size, setSize] = React.useState('sm');",
      ),
      expected: 'Text{"size":"sm"}("sm")',
    },
    {
      name: 'the lazy form with an expression body',
      source: core('Text', `<>${list}</>`).replace(
        'export function Screen() {',
        `export function Screen() {\n  const [rows, setRows] = useState(() => [${rows}]);`,
      ),
      expected: 'Text("Ada") Text("Alan")',
    },
    {
      name: 'the lazy form with a block body is unknown',
      source: core('Text', '<Text>{label}</Text>').replace(
        'export function Screen() {',
        "export function Screen() {\n  const [label] = useState(() => { return 'x'; });",
      ),
      expected: 'Text(?)',
    },
    {
      name: 'the setter and the other elements are unknown',
      source: core('Text', '<Text>{setLabel}</Text>').replace(
        'export function Screen() {',
        "export function Screen() {\n  const [label, setLabel] = useState('x');",
      ),
      expected: 'Text(?)',
    },
    {
      name: 'let and other hooks are still unknown',
      source: core('Text', '<Text>{label}</Text>').replace(
        'export function Screen() {',
        "export function Screen() {\n  let [label] = useState('x');",
      ),
      expected: 'Text(?)',
    },
    {
      name: 'a name that is not the React hook',
      source: core('Text', '<Text>{label}</Text>').replace(
        'export function Screen() {',
        "export function Screen() {\n  const [label] = other.useState('x');",
      ),
      expected: 'Text(?)',
    },
  ])('$name', ({ source, expected }) => {
    expect(parse(source)).toBe(expected);
  });
});

describe('.map over a known array', () => {
  const table = (rows: string, before: string) =>
    core('Table, Badge', `<Table><Table.Tbody>${rows}</Table.Tbody></Table>`, before);
  const rows =
    "const rows = [{ name: 'Ada', status: 'Active' }, { name: 'Alan', status: 'Invited' }];";

  it.each<Case>([
    {
      name: 'an arrow with an expression body and member access',
      source: table(
        '{rows.map((r) => <Table.Tr key={r.name}><Table.Td>{r.name}</Table.Td></Table.Tr>)}',
        rows,
      ),
      expected: 'Table(TableTbody(TableTr(TableTd("Ada")) TableTr(TableTd("Alan"))))',
    },
    {
      name: 'a destructured parameter and a prop from a row',
      source: table(
        '{rows.map(({ name, status }) => (<Table.Tr key={name}><Table.Td>{name}</Table.Td><Table.Td><Badge color="green">{status}</Badge></Table.Td></Table.Tr>))}',
        rows,
      ),
      expected:
        'Table(TableTbody(TableTr(TableTd("Ada") TableTd(Badge{"color":"green"}("Active"))) TableTr(TableTd("Alan") TableTd(Badge{"color":"green"}("Invited")))))',
    },
    {
      name: 'a block body with a return and a constant, and the index parameter',
      source: table(
        '{rows.map((r, i) => { const label = `$' +
          '{i + 1}. $' +
          '{r.name}`; return <Table.Tr key={i}><Table.Td>{label}</Table.Td></Table.Tr>; })}',
        rows,
      ),
      expected: 'Table(TableTbody(TableTr(TableTd("1. Ada")) TableTr(TableTd("2. Alan"))))',
    },
    {
      name: 'a function expression, an array written inline, and a nested map',
      source: core(
        'Text',
        '<>{[[1, 2], [3]].map(function (row) { return row.map((n) => <Text key={n}>{n}</Text>); })}</>',
      ),
      expected: 'Text("1") Text("2") Text("3")',
    },
    {
      name: 'a callback parameter shadows a constant of the same name',
      source: core(
        'Text',
        '<>{names.map((name) => <Text>{name}</Text>)}</>',
        "const name = 'outer';\nconst names = ['a'];",
      ),
      expected: 'Text("a")',
    },
    {
      name: 'an array that is not known stays unknown',
      source: core(
        'Text',
        '<>{items.map((i) => <Text>{i}</Text>)}</>',
        'const items = useItems();',
      ),
      expected: '?',
    },
    {
      name: 'elements that are not known inside a known array stay unknown per element',
      source: core('Text', '<>{[1, 2].map((n) => <Text>{n}{extra}</Text>)}</>'),
      expected: 'Text("1" ?) Text("2" ?)',
    },
  ])('$name', ({ source, expected }) => {
    expect(parse(source)).toBe(expected);
  });

  it('reads compound parts written as member tags and as named imports alike', () => {
    const member = parse(
      core('Table', '<Table><Table.Tr><Table.Td>a</Table.Td></Table.Tr></Table>'),
    );
    const named = parse(
      core('Table, TableTr, TableTd', '<Table><TableTr><TableTd>a</TableTd></TableTr></Table>'),
    );
    expect(member).toBe('Table(TableTr(TableTd("a")))');
    expect(named).toBe(member);
  });
});

describe('local helper components', () => {
  const card = `function StatCard({ label, value }: { label: string; value: string }) {
  return <Card><Text>{label}</Text><Title>{value}</Title></Card>;
}`;
  it.each<Case>([
    {
      name: 'a function declaration with destructured props',
      source: core('Card, Text, Title', '<StatCard label="Churn" value="2.1%" />', card),
      expected: 'Card(Text("Churn") Title("2.1%"))',
    },
    {
      name: 'a const arrow reading props.x, with a default value',
      source: core(
        'Card, Text',
        '<><Tile text="a" /><Tile /></>',
        "const Tile = (props: { text?: string }) => <Card><Text>{props.text ?? 'none'}</Text></Card>;\nconst Tile2 = null;",
      ),
      expected: 'Card(Text("a")) Card(Text("none"))',
    },
    {
      name: 'a destructuring default and an unknown argument',
      source: core(
        'Badge',
        '<><Pill /><Pill tone="red" /><Pill tone={tone} /></>',
        "function Pill({ tone = 'gray' }) { return <Badge color={tone}>x</Badge>; }",
      ),
      expected: 'Badge{"color":"gray"}("x") Badge{"color":"red"}("x") Badge!color("x")',
    },
    {
      name: 'children and a JSX prop',
      source: core(
        'Card, Button, Title',
        '<Panel action={<Button>Go</Button>}><Title>Body</Title></Panel>',
        'function Panel({ children, action }) { return <Card>{action}{children}</Card>; }',
      ),
      expected: 'Card(Button("Go") Title("Body"))',
    },
    {
      name: 'a helper used in a map, with a spread of a known object',
      source: core(
        'Card, Text',
        '<>{items.map((item) => <Item key={item.label} {...item} />)}</>',
        "const items = [{ label: 'a' }, { label: 'b' }];\nfunction Item({ label }) { return <Card><Text>{label}</Text></Card>; }",
      ),
      expected: 'Card(Text("a")) Card(Text("b"))',
    },
    {
      name: 'a helper that uses another helper',
      source: core(
        'Card, Text',
        '<Outer />',
        'function Inner() { return <Text>in</Text>; }\nfunction Outer() { return <Card><Inner /></Card>; }',
      ),
      expected: 'Card(Text("in"))',
    },
    {
      name: 'a helper that renders itself stops instead of looping',
      source: core('Card', '<Loop />', 'function Loop() { return <Card><Loop /></Card>; }'),
      expected: '__LOOP__',
    },
    {
      name: 'a component from another file is not followed',
      source: `import { Card } from '@mantine/core';
import { Fancy } from './fancy';
export function Screen() { return <Fancy><Card>x</Card></Fancy>; }`,
      expected: 'Card("x")',
    },
  ])('$name', ({ source, expected }) => {
    const actual = parse(source);
    if (expected === '__LOOP__') {
      expect(actual.startsWith('Card(Card(')).toBe(true);
      expect(actual.length).toBeLessThan(2000);
    } else expect(actual).toBe(expected);
  });

  it('keeps regions that a wrapper component puts around them', () => {
    const source = core(
      'Title, Text',
      '<Page><header><Title>T</Title></header><main><Text>M</Text></main></Page>',
      'function Page({ children }) { return <div className="page">{children}</div>; }',
    );
    expect(parse(source, mantine, 'header')).toBe('Title("T")');
    expect(parse(source, mantine, 'main')).toBe('Text("M")');
  });

  it('finds a region inside a helper', () => {
    const source = core(
      'Title',
      '<Head />',
      'function Head() { return <header><Title>T</Title></header>; }',
    );
    expect(parse(source, mantine, 'header')).toBe('Title("T")');
  });
});

describe('props, spreads and text', () => {
  it.each<Case>([
    {
      name: 'a prop that is undefined is not passed',
      source: core(
        'Badge',
        '<Badge size={undefined} color={cfg.size}>x</Badge>',
        'const cfg = {};',
      ),
      expected: 'Badge("x")',
    },
    {
      name: 'a known object spread onto a design-system component',
      source: core(
        'Badge',
        '<Badge {...base} variant="light">x</Badge>',
        "const base = { color: 'red', size: 'sm' };",
      ),
      expected: 'Badge{"color":"red","size":"sm","variant":"light"}("x")',
    },
    {
      name: 'rest props of a local component go on to the component inside',
      source: core(
        'TextInput',
        '<Field label="Name" required />',
        'function Field({ label, ...rest }) { return <TextInput label={label} {...rest} />; }',
      ),
      expected: 'TextInput{"required":true}(label=("Name"))'.replace(
        '{"required":true}(label=("Name"))',
        '{"required":true}label=("Name")',
      ),
    },
    {
      name: 'text and values join into one string, and spaces between elements are dropped',
      source: core(
        'Text, Badge',
        '<Text>Hello, {name}! <Badge>a</Badge> {n} items</Text>',
        "const name = 'Ada';\nconst n = 3;",
      ),
      expected: 'Text("Hello, Ada! " Badge("a") " 3 items")',
    },
    {
      name: 'length of a known array',
      source: core('Text', '<Text>{rows.length} rows</Text>', 'const rows = [1, 2, 3];'),
      expected: 'Text("3 rows")',
    },
    {
      name: 'a spacing wrapper that is not a div',
      source: `import { Button } from '@/components/ui/button';\nexport function Screen() { return <form className="flex gap-2"><Button>a</Button></form>; }`,
      expected: '@stack{"direction":"row","gap":"sm"}(Button("a"))',
    },
  ])('$name', ({ source, expected }) => {
    expect(parse(source, source.includes('@/components') ? shadcn : mantine)).toBe(expected);
  });
});

describe('conditionals and fragments', () => {
  it.each<Case>([
    {
      name: '&& with a known true condition',
      source: core('Text', '<>{yes && <Text>a</Text>}</>', 'const yes = true;'),
      expected: 'Text("a")',
    },
    {
      name: '&& with a known false condition drops the element',
      source: core('Text', '<>{no && <Text>a</Text>}<Text>b</Text></>', 'const no = false;'),
      expected: 'Text("b")',
    },
    {
      name: '&& with an unknown condition keeps the element',
      source: core('Text', '<>{loading && <Text>a</Text>}</>', 'const loading = useLoading();'),
      expected: 'Text("a")',
    },
    {
      name: 'a ternary with a known condition takes one branch',
      source: core(
        'Text',
        "<>{mode === 'edit' ? <Text>e</Text> : <Text>v</Text>}{!mode ? <Text>x</Text> : null}</>",
        "const mode = 'view';",
      ),
      expected: 'Text("v")',
    },
    {
      name: 'a ternary with an unknown condition takes the first branch',
      source: core(
        'Text',
        '<>{open ? <Text>a</Text> : <Text>b</Text>}</>',
        'const open = useOpen();',
      ),
      expected: 'Text("a")',
    },
    {
      name: 'a condition from a destructured helper prop, and fragments in the branches',
      source: core(
        'Text',
        '<><Row wide /><Row /></>',
        'function Row({ wide }) { return <>{wide ? <><Text>w1</Text><Text>w2</Text></> : <Text>n</Text>}</>; }',
      ),
      expected: 'Text("w1") Text("w2") Text("n")',
    },
    {
      name: 'text from a ternary',
      source: core('Text', "<Text>{admin ? 'Admin' : 'Viewer'}</Text>", 'const admin = true;'),
      expected: 'Text("Admin")',
    },
  ])('$name', ({ source, expected }) => {
    expect(parse(source)).toBe(expected);
  });
});

describe('class names built by cn, clsx and template literals', () => {
  const flex = (className: string, before = '') =>
    `import { Button } from '@/components/ui/button';\nimport { cn } from '@/lib/utils';\n${before}\nexport function Screen() { return <div className=${className}><Button>a</Button></div>; }`;

  it.each<Case>([
    {
      name: 'cn with several strings',
      source: flex("{cn('flex flex-row', 'gap-2', 'items-center')}"),
      expected: '@stack{"direction":"row","gap":"sm","align":"center"}(Button("a"))',
    },
    {
      name: 'clsx with an object, a known false entry and an unknown condition',
      source: flex(
        "{clsx('flex', 'gap-2', { 'items-center': true, 'justify-end': false }, ok && 'flex-col')}",
        'const ok = useOk();',
      ),
      expected: '@stack{"gap":"sm","align":"center"}(Button("a"))',
    },
    {
      name: 'a ternary inside cn with an unknown condition takes the first branch',
      source: flex("{cn('flex gap-2', wide ? 'flex-row' : 'flex-col')}", 'const wide = useWide();'),
      expected: '@stack{"direction":"row","gap":"sm"}(Button("a"))',
    },
    {
      name: 'a template literal with a known and an unknown part',
      source: flex('{`flex $' + '{dir} gap-2 $' + '{other}`}', "const dir = 'flex-col';"),
      expected: '@stack{"gap":"sm"}(Button("a"))',
    },
    {
      name: 'a constant class string',
      source: flex('{base}', "const base = 'flex flex-row gap-2';"),
      expected: '@stack{"direction":"row","gap":"sm"}(Button("a"))',
    },
  ])('$name', ({ source, expected }) => {
    expect(parse(source, shadcn)).toBe(expected);
  });
});

describe('calls of local style helpers', () => {
  const div = (style: string, before: string) =>
    core('Button', `<div style={${style}}><Button>a</Button></div>`, before);
  const colRow = `const col = (gap: number, extra: React.CSSProperties = {}): React.CSSProperties => ({ display: 'flex', flexDirection: 'column', gap, ...extra });
const row = (gap: number, extra: React.CSSProperties = {}): React.CSSProperties => ({ display: 'flex', flexDirection: 'row', gap, ...extra });`;

  it.each<Case>([
    {
      name: 'the col helper with a gap and an extra style',
      source: div("col(8, { alignItems: 'flex-start' })", colRow),
      expected: '@stack{"gap":"sm","align":"start"}(Button("a"))',
    },
    {
      name: 'the row helper, with its default extra',
      source: div('row(16)', colRow),
      expected: '@stack{"direction":"row"}(Button("a"))',
    },
    {
      name: 'a helper spread into a larger style',
      source: div('{ ...col(4), padding: 8 }', colRow),
      expected: '@stack{"gap":"xs"}(Button("a"))',
    },
    {
      name: 'a function declaration with a return statement',
      source: div('col(8)', "function col(gap: number) { return { display: 'flex', gap }; }"),
      expected: '@stack{"direction":"row","gap":"sm"}(Button("a"))',
    },
    {
      name: 'a destructured parameter with defaults',
      source: div(
        'box({ gap: 4 })',
        "const box = ({ gap = 8, dir = 'column' }) => ({ display: 'flex', flexDirection: dir, gap });",
      ),
      expected: '@stack{"gap":"xs"}(Button("a"))',
    },
    {
      name: 'a default that uses an earlier parameter',
      source: div(
        'box(8)',
        "const box = (gap: number, pad = gap * 2) => ({ display: 'flex', gap, padding: pad });",
      ),
      expected: '@stack{"direction":"row","gap":"sm"}(Button("a"))',
    },
    {
      name: 'a helper that calls another helper',
      source: div(
        'wide()',
        "const col = (gap) => ({ display: 'flex', flexDirection: 'column', gap });\nconst wide = () => col(24);",
      ),
      expected: '@stack{"gap":"lg"}(Button("a"))',
    },
    {
      name: 'a helper with several statements stays unknown',
      source: div(
        'col(8)',
        "const col = (gap) => { const x = 1; return { display: 'flex', gap }; };",
      ),
      expected: 'Button("a")',
    },
    {
      name: 'an argument that is code leaves the whole style unknown',
      source: div(
        'col(size)',
        "const size = useSize();\nconst col = (gap) => ({ display: 'flex', flexDirection: 'column', gap });",
      ),
      expected: 'Button("a")',
    },
    {
      name: 'a helper that calls itself stops at the depth cap',
      source: div('loop(1)', 'const loop = (n) => loop(n + 1);'),
      expected: 'Button("a")',
    },
    {
      name: 'a spread argument is not evaluated',
      source: div(
        'col(...args)',
        "const args = [8];\nconst col = (gap) => ({ display: 'flex', gap });",
      ),
      expected: 'Button("a")',
    },
  ])('$name', ({ source, expected }) => {
    expect(parse(source)).toBe(expected);
  });
});

describe('Mantine spacing tokens', () => {
  it.each<Case>([
    {
      name: 'Stack gap="sm" is 12px, not a stack size',
      source: core('Stack, Text', '<Stack gap="sm"><Text>a</Text></Stack>'),
      expected: '@stack~gap12(Text("a"))',
    },
    {
      name: 'Group gap="xs" is 10px',
      source: core('Group, Text', '<Group gap="xs"><Text>a</Text></Group>'),
      expected: '@stack{"direction":"row","align":"center","wrap":true}~gap10(Text("a"))',
    },
    {
      name: 'Stack gap="md" and a number gap keep their stack names',
      source: core('Stack, Text', '<Stack gap="md"><Stack gap={8}><Text>a</Text></Stack></Stack>'),
      expected: '@stack(@stack{"gap":"sm"}(Text("a")))',
    },
    {
      name: 'xl is 32px, lg is 20px',
      source: core('Stack, Text', '<Stack gap="xl"><Stack gap="lg"><Text>a</Text></Stack></Stack>'),
      expected: '@stack{"gap":"xl"}(@stack~gap20(Text("a")))',
    },
  ])('$name', ({ source, expected }) => {
    expect(parse(source)).toBe(expected);
  });

  it.each<Case>([
    {
      name: 'a Tailwind gap with no stack size (gap-3 is 12px)',
      source: `import { Button } from '@/components/ui/button';\nexport function Screen() { return <div className="flex flex-col gap-3"><Button>a</Button></div>; }`,
      expected: '@stack~gap12(Button("a"))',
    },
  ])('$name', ({ source, expected }) => {
    expect(parse(source, shadcn)).toBe(expected);
  });
});
