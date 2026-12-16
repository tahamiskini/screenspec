import type { ImportRef, StackElement, StackEmitter, StackSettings } from '@screen-builder/catalog';
import { STACK, stackSettings } from './builtins.ts';
import { LAYOUTS, regionSpacing } from './layouts.ts';
import { isNode, type PropValue, type SlotItem, type Spec, type SpecNode } from './types.ts';

/** How to import each component, by catalog name. A component map's `components` fits this shape. */
export type ImportTable = Readonly<
  Record<
    string,
    {
      readonly import: ImportRef;
      /**
       * Whether the component flows inline (a button) rather than filling the width, as in the component
       * map. Inline items directly in a region are written with `alignSelf: 'flex-start'`, like the canvas
       * shows them. Absent means not inline.
       */
      readonly inline?: boolean | ((props: Readonly<Record<string, unknown>>) => boolean);
    }
  >
>;

const WIDTH = 100;

/** HTML elements for regions with a matching meaning; others are a `div`. */
const REGION_ELEMENTS: Readonly<Record<string, string>> = {
  header: 'header',
  main: 'main',
  sidebar: 'aside',
  footer: 'footer',
};

/**
 * A screen as a React component file: real imports from the component map, the layout as a plain CSS grid
 * (with the same gap between regions as the canvas),
 * and each node as JSX with its props. Events, data and routing are left for the developer or agent to
 * connect. The same input always gives the same file. A component missing from `imports` becomes a comment.
 * Each region is a flex column with the layout's gap and padding, as on the canvas. A `@stack` is written
 * by `stack` (the design system's own idiom, from its component map), or as a `div` with an inline style.
 */
export function toTsx(spec: Spec, imports: ImportTable, stack?: StackEmitter): string {
  const used = new Map<string, UsedImports>();
  const printer: Printer = { imports, used, stack };
  const name = componentName(spec.name);
  const { areas, columns, regions } = grid(spec);
  const spacing = regionSpacing(spec.layout);

  const body = [
    '    <div',
    '      style={{',
    "        display: 'grid',",
    `        gridTemplateAreas: ${js(areas)},`,
    `        gridTemplateColumns: ${js(columns)},`,
    `        gap: ${spacing.gap},`,
    '      }}',
    '    >',
    ...regions.flatMap((region) =>
      regionLines(printer, region, spec.regions[region] ?? [], spacing),
    ),
    '    </div>',
  ];

  return [
    ...importLines(used),
    '',
    '/**',
    ` * The ${comment(JSON.stringify(spec.name))} screen from Screen Builder (${comment(`${spec.designSystem.name} ${spec.designSystem.version}`)}).`,
    ` * Layout ${comment(spec.layout)}: ${regions.map(comment).join(', ')}. Events, data and routing are left to connect.`,
    ' */',
    `export function ${name}() {`,
    '  return (',
    ...body,
    '  );',
    '}',
    '',
  ].join('\n');
}

interface Printer {
  readonly imports: ImportTable;
  readonly stack: StackEmitter | undefined;
  /** Imports used so far, by module. */
  readonly used: Map<string, UsedImports>;
}

interface UsedImports {
  readonly named: Set<string>;
  readonly defaults: Set<string>;
}

/** The layout's grid, or one region per row for a layout the validator would reject. */
function grid(spec: Spec): { areas: string; columns: string; regions: readonly string[] } {
  const layout = LAYOUTS[spec.layout];
  if (layout) return { areas: layout.areas, columns: layout.columns, regions: layout.regions };
  const regions = Object.keys(spec.regions);
  return {
    areas: regions.map((region) => `"${region}"`).join(' '),
    columns: 'minmax(0, 1fr)',
    regions,
  };
}

function regionLines(
  printer: Printer,
  region: string,
  items: readonly SlotItem[],
  { gap, padding }: { gap: number; padding: number },
): string[] {
  const tag = REGION_ELEMENTS[region] ?? 'div';
  const style = [
    `      <${tag}`,
    '        style={{',
    `          gridArea: ${js(region)},`,
    "          display: 'flex',",
    "          flexDirection: 'column',",
    `          gap: ${gap},`,
    `          padding: ${padding},`,
    '        }}',
  ];
  if (items.length === 0) return [...style, '      />'];
  return [
    ...style,
    '      >',
    ...items.flatMap((item) => itemLines(printer, item, 8, true)),
    `      </${tag}>`,
  ];
}

/** `inRegion`: the item sits directly in a region, which is a flex column that stretches its items. */
function itemLines(printer: Printer, item: SlotItem, indent: number, inRegion = false): string[] {
  return isNode(item)
    ? nodeLines(printer, item, indent, inRegion)
    : [`${pad(indent)}${jsxText(item)}`];
}

function nodeLines(printer: Printer, node: SpecNode, indent: number, inRegion = false): string[] {
  const element = elementFor(printer, node);
  if (!element) {
    return [`${pad(indent)}{/* ${comment(node.component)} is not in the component map */}`];
  }
  const { tag } = element;
  // The canvas keeps inline components (buttons) at their own width in a region, and stretches the rest.
  const inline = inRegion && isInline(printer.imports[node.component], node);
  const attributes = [...element.attributes, ...(inline ? [FLEX_START] : [])];
  const children = node.slots?.children ?? [];
  const head = [tag, ...attributes].join(' ');
  const at = pad(indent);

  if (children.length === 0) {
    const line = `${at}<${head} />`;
    return line.length <= WIDTH ? [line] : [...openTag(tag, attributes, indent), `${at}/>`];
  }
  const [first] = children;
  const { childStyle } = element;
  if (children.length === 1 && typeof first === 'string' && !childStyle) {
    const line = `${at}<${head}>${jsxText(first)}</${tag}>`;
    if (line.length <= WIDTH) return [line];
  }
  const opening = `${at}<${head}>`;
  return [
    ...(opening.length <= WIDTH ? [opening] : [...openTag(tag, attributes, indent), `${at}>`]),
    ...children.flatMap((item) =>
      childStyle
        ? [
            `${pad(indent + 2)}<div style={{ ${childStyle} }}>`,
            ...itemLines(printer, item, indent + 4),
            `${pad(indent + 2)}</div>`,
          ]
        : itemLines(printer, item, indent + 2),
    ),
    `${at}</${tag}>`,
  ];
}

const FLEX_START = "style={{ alignSelf: 'flex-start' }}";

function isInline(entry: ImportTable[string] | undefined, node: SpecNode): boolean {
  const inline = entry?.inline;
  return typeof inline === 'function' ? inline(node.props ?? {}) : (inline ?? false);
}

/** The tag and attributes a node is written with, or undefined when the component map doesn't have it. */
function elementFor(
  printer: Printer,
  node: SpecNode,
): { tag: string; attributes: string[]; childStyle?: string } | undefined {
  if (node.component === STACK) {
    const { tag, attributes, imports, childStyle } = (printer.stack ?? divStack)(
      stackSettings(node.props),
    );
    for (const ref of imports ?? []) addImport(printer, ref);
    return { tag, attributes: [...attributes], childStyle };
  }
  const tag = use(printer, node.component);
  if (!tag) return undefined;
  return {
    tag,
    attributes: [
      ...Object.entries(node.props ?? {}).map(([name, value]) => propAttribute(name, value)),
      ...Object.entries(node.slots ?? {})
        .filter(([slot]) => slot !== 'children')
        .map(([slot, items]) => slotAttribute(printer, slot, items)),
    ],
  };
}

const JUSTIFY_CONTENT = { center: 'center', end: 'flex-end', between: 'space-between' } as const;

const ALIGN_ITEMS = { stretch: 'stretch', start: 'flex-start', center: 'center', end: 'flex-end' };

/** A stack for a design system without a `stack` emitter: a `div` that is a flex box. */
function divStack({ direction, gap, align, wrap, justify, grow }: StackSettings): StackElement {
  const style = [
    "display: 'flex'",
    `flexDirection: '${direction}'`,
    ...(gap > 0 ? [`gap: ${gap}`] : []),
    ...(align === 'stretch' ? [] : [`alignItems: '${ALIGN_ITEMS[align]}'`]),
    ...(justify === 'start' ? [] : [`justifyContent: '${JUSTIFY_CONTENT[justify]}'`]),
    ...(wrap && direction === 'row' ? ["flexWrap: 'wrap'"] : []),
  ];
  return {
    tag: 'div',
    attributes: [`style={{ ${style.join(', ')} }}`],
    ...(grow
      ? { childStyle: `flex: '1 1 0', ${direction === 'row' ? 'minWidth' : 'minHeight'}: 0` }
      : {}),
  };
}

/** An opening tag with one attribute per line, without its closing `>` or `/>`. */
function openTag(tag: string, attributes: readonly string[], indent: number): string[] {
  return [
    `${pad(indent)}<${tag}`,
    ...attributes.map((attribute) => `${pad(indent + 2)}${attribute}`),
  ];
}

/** A named slot is a prop: text as a string, components as JSX on one line. */
function slotAttribute(printer: Printer, slot: string, items: readonly SlotItem[]): string {
  const [first] = items;
  if (items.length === 1 && typeof first === 'string') return propAttribute(slot, first);
  const parts = items.map((item) =>
    isNode(item) ? nodeLines(printer, item, 0).join(' ') : jsxText(item),
  );
  return `${slot}={${parts.length === 1 ? parts[0] : `<>${parts.join('')}</>`}}`;
}

/** Like JSX is usually written: `required`, `variant="light"`, `order={2}`. */
function propAttribute(name: string, value: PropValue): string {
  if (value === true) return name;
  if (typeof value === 'string' && !/["&\\\n]/.test(value)) return `${name}="${value}"`;
  return `${name}={${js(value)}}`;
}

/** Text as a JSX child, or as a string expression when JSX would change or reject it. */
function jsxText(text: string): string {
  return /^\s|\s$|[{}<>&\n]/.test(text) || text === '' ? `{${js(text)}}` : text;
}

/** A JavaScript literal in the usual style: single quotes, `{ key: value }`. */
function js(value: PropValue): string {
  if (typeof value === 'string')
    return `'${value.replace(/[\\']/g, '\\$&').replace(/\n/g, '\\n')}'`;
  if (value === null || typeof value !== 'object') return String(value);
  if (Array.isArray(value)) return `[${value.map(js).join(', ')}]`;
  const entries = Object.entries(value).map(([key, item]) => `${propertyKey(key)}: ${js(item)}`);
  return entries.length > 0 ? `{ ${entries.join(', ')} }` : '{}';
}

function propertyKey(key: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(key) ? key : js(key);
}

/** Records the import a component needs and returns how to write it, e.g. "Table.Thead". */
function use(printer: Printer, component: string): string | undefined {
  const ref = printer.imports[component]?.import;
  return ref ? addImport(printer, ref) : undefined;
}

function addImport(printer: Printer, ref: ImportRef): string {
  const used = printer.used.get(ref.from) ?? {
    named: new Set<string>(),
    defaults: new Set<string>(),
  };
  (ref.kind === 'default' ? used.defaults : used.named).add(ref.name);
  printer.used.set(ref.from, used);
  return ref.member ? `${ref.name}.${ref.member}` : ref.name;
}

function importLines(used: ReadonlyMap<string, UsedImports>): string[] {
  return [...used.keys()].sort().flatMap((from) => {
    const imports = used.get(from);
    const named = [...(imports?.named ?? [])].sort();
    const [first, ...others] = [...(imports?.defaults ?? [])].sort();
    return [
      ...importStatement(from, first, named),
      // A second default import from one module can't share a statement.
      ...others.flatMap((local) => importStatement(from, local, [])),
    ];
  });
}

/** `import Local, { A, B } from 'from';`, with one name per line when that is too long. */
function importStatement(
  from: string,
  local: string | undefined,
  names: readonly string[],
): string[] {
  if (names.length === 0) return local ? [`import ${local} from '${from}';`] : [];
  const head = local ? `import ${local}, ` : 'import ';
  const line = `${head}{ ${names.join(', ')} } from '${from}';`;
  if (line.length <= WIDTH) return [line];
  return [`${head}{`, ...names.map((name) => `  ${name},`), `} from '${from}';`];
}

/** "Team members" → "TeamMembersScreen". */
function componentName(screen: string): string {
  const words = screen.match(/[A-Za-z0-9]+/g) ?? [];
  const base = words.map((word) => word[0]?.toUpperCase() + word.slice(1)).join('');
  const name = /^[A-Za-z]/.test(base) ? base : `Screen${base}`;
  return name.endsWith('Screen') ? name : `${name}Screen`;
}

/** Keeps user text from closing a comment early. */
function comment(text: string): string {
  return text.replaceAll('*/', '*\\/');
}

function pad(indent: number): string {
  return ' '.repeat(indent);
}
