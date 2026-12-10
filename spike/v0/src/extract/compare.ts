import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './extract.js';

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

/** Key order and enum order carry no meaning, and the root description differs on purpose. */
function normalize(value: Json, key = '', isRoot = false): Json {
  if (Array.isArray(value)) {
    const items = value.map((v) => normalize(v));
    return key === 'enum' || key === 'required'
      ? items.sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))
      : items;
  }
  if (value && typeof value === 'object') {
    const out: { [k: string]: Json } = {};
    for (const k of Object.keys(value).sort()) {
      if (isRoot && k === 'description') continue;
      out[k] = normalize(value[k]!, k);
    }
    return out;
  }
  return value;
}

function diff(a: Json, b: Json, where: string, out: string[]) {
  if (JSON.stringify(a) === JSON.stringify(b)) return;
  const bothObjects = a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b);
  if (!bothObjects) {
    out.push(`${where || '(root)'}\n    hand:      ${JSON.stringify(a)}\n    generated: ${JSON.stringify(b)}`);
    return;
  }
  const keys = new Set([...Object.keys(a as object), ...Object.keys(b as object)]);
  for (const k of [...keys].sort()) {
    const av = (a as Record<string, Json>)[k];
    const bv = (b as Record<string, Json>)[k];
    if (av === undefined) out.push(`${where}.${k}: only in generated -> ${JSON.stringify(bv)}`);
    else if (bv === undefined) out.push(`${where}.${k}: only in hand-written -> ${JSON.stringify(av)}`);
    else diff(av, bv, `${where}.${k}`, out);
  }
}

const name = process.argv[2] ?? 'Button';
const read = (dir: string) =>
  JSON.parse(fs.readFileSync(path.join(ROOT, 'schemas', dir, `${name}.props.schema.json`), 'utf8')) as Json;

const hand = normalize(read('hand'), '', true);
const generated = normalize(read('generated'), '', true);
const problems: string[] = [];
diff(hand, generated, '', problems);

if (problems.length === 0) {
  console.log(`${name}: generated schema matches the hand-written one`);
} else {
  console.log(`${name}: ${problems.length} difference(s)\n`);
  for (const p of problems) console.log(`  ${p}`);
  process.exitCode = 1;
}
