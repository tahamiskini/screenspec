import { isParsedNode, type ParsedItem, type ParsedNode } from './types.ts';

/** A component in a forest, in postorder, with what the matcher and the report need. */
export interface FlatNode {
  readonly node: ParsedNode;
  /** Two nodes can match only when their labels are equal: the component, and the slot when it isn't `children`. */
  readonly label: string;
  /** Where it is, e.g. `main > Card > @stack > Button "Sign in"`. */
  readonly path: string;
  /** Index of the leftmost leaf of its subtree. */
  readonly leftmost: number;
}

/** The text a node shows, for the report. */
function firstText(node: ParsedNode): string {
  for (const items of Object.values(node.slots)) {
    const text = items.find((item) => typeof item === 'string');
    if (typeof text === 'string')
      return ` "${text.length > 30 ? `${text.slice(0, 30)}...` : text}"`;
  }
  return '';
}

/** The nodes of a forest (a region's items) in postorder, with nested slot content as children. */
export function flatten(items: readonly ParsedItem[], region: string): FlatNode[] {
  const out: FlatNode[] = [];
  const visit = (list: readonly ParsedItem[], slot: string, parent: string) => {
    for (const item of list) {
      if (!isParsedNode(item)) continue;
      const path = `${parent} > ${item.component}${firstText(item)}`;
      const start = out.length;
      const slots = Object.entries(item.slots).sort(([a], [b]) =>
        a === 'children' ? -1 : b === 'children' ? 1 : a.localeCompare(b),
      );
      for (const [name, children] of slots) visit(children, name, path);
      out.push({
        node: item,
        label: slot === 'children' ? item.component : `${slot}:${item.component}`,
        path,
        leftmost: start,
      });
    }
  };
  visit(items, 'children', region === '' ? '(outside regions)' : region);
  return out;
}

/** What a match costs on top of nothing, per unit of difference: small enough that no number of matches beats a deletion. */
const TIE_BREAK = 0.001;

/** A tree edit distance with the nodes it matched, as pairs of indexes into the two forests. */
export interface Alignment {
  /** Deleted plus inserted nodes: `expected + actual - 2 * pairs`, since a rename isn't allowed. */
  readonly distance: number;
  readonly pairs: readonly (readonly [expected: number, actual: number])[];
}

/**
 * The ordered tree edit distance between two forests (Zhang and Shasha's recurrence): the fewest node
 * deletions and insertions that turn one forest into the other, where deleting a node lifts its children
 * into its place. Nodes match only on equal labels, so a wrong component costs a deletion and an insertion
 * while its children can still match. The matched pairs are recovered by walking the choices back.
 *
 * `difference` (0 to 1) says how much two same-labelled nodes differ in their props. It only breaks ties
 * between equally good matchings, e.g. which of two Buttons a lone Button belongs to, at a cost far below
 * one deletion.
 */
export function alignForests(
  expected: readonly FlatNode[],
  actual: readonly FlatNode[],
  difference: (expected: FlatNode, actual: FlatNode) => number = () => 0,
): Alignment {
  const size = Math.max(expected.length, actual.length) + 2;
  const memo = new Map<number, number>();
  const matchCost = (a: FlatNode, b: FlatNode) => TIE_BREAK * difference(a, b);

  // A forest is the postorder range [l, i]: every subtree rooted at or before i, from l on. i < l is empty.
  const forestDistance = (l1: number, i: number, l2: number, j: number): number => {
    if (i < l1) return j - l2 + 1;
    if (j < l2) return i - l1 + 1;
    const key = ((l1 * size + (i + 1)) * size + l2) * size + (j + 1);
    const known = memo.get(key);
    if (known !== undefined) return known;
    let best = Math.min(1 + forestDistance(l1, i - 1, l2, j), 1 + forestDistance(l1, i, l2, j - 1));
    const a = expected[i];
    const b = actual[j];
    if (a && b && a.label === b.label) {
      best = Math.min(
        best,
        forestDistance(l1, a.leftmost - 1, l2, b.leftmost - 1) +
          forestDistance(a.leftmost, i - 1, b.leftmost, j - 1) +
          matchCost(a, b),
      );
    }
    memo.set(key, best);
    return best;
  };

  forestDistance(0, expected.length - 1, 0, actual.length - 1);
  const pairs: [number, number][] = [];
  const pending: [number, number, number, number][] = [
    [0, expected.length - 1, 0, actual.length - 1],
  ];
  for (let task = pending.pop(); task; task = pending.pop()) {
    let [l1, i, l2, j] = task;
    while (i >= l1 && j >= l2) {
      const current = forestDistance(l1, i, l2, j);
      const a = expected[i];
      const b = actual[j];
      if (
        a &&
        b &&
        a.label === b.label &&
        Math.abs(
          current -
            (forestDistance(l1, a.leftmost - 1, l2, b.leftmost - 1) +
              forestDistance(a.leftmost, i - 1, b.leftmost, j - 1) +
              matchCost(a, b)),
        ) < 1e-9
      ) {
        pairs.push([i, j]);
        pending.push([a.leftmost, i - 1, b.leftmost, j - 1]);
        i = a.leftmost - 1;
        j = b.leftmost - 1;
      } else if (Math.abs(current - (1 + forestDistance(l1, i - 1, l2, j))) < 1e-9) i -= 1;
      else j -= 1;
    }
  }
  return { distance: expected.length + actual.length - 2 * pairs.length, pairs };
}
