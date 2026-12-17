import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/** Conditions of an `exports` target that name code the browser can run, in order of preference. */
const RUNTIME_CONDITIONS = ['import', 'module', 'browser', 'default', 'require'];

function runtimeTarget(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(runtimeTarget).find((target) => target !== undefined);
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const condition of RUNTIME_CONDITIONS) {
      if (condition in record) {
        const target = runtimeTarget(record[condition]);
        if (target !== undefined) return target;
      }
    }
  }
  return undefined;
}

/**
 * The file each module specifier of a library folder resolves to at run time (`kite-ui` and
 * `kite-ui/avatar` to absolute paths, styles included), read from its package.json. The wizard's live
 * preview imports these through Vite's `/@fs/` URLs, because nothing is installed for the library yet.
 * Wildcard entries and entries without a file are left out. Returns `{}` when there is no readable package.json.
 */
export function moduleFiles(dir: string): Record<string, string> {
  const file = path.join(dir, 'package.json');
  if (!existsSync(file)) return {};
  let pkg: { name?: string; exports?: unknown; module?: string; main?: string };
  try {
    pkg = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return {};
  }
  if (!pkg.name) return {};
  const result: Record<string, string> = {};
  const add = (key: string, target: string | undefined) => {
    if (target === undefined || key.includes('*') || key === './package.json') return;
    const specifier = key === '.' ? pkg.name : `${pkg.name}/${key.replace(/^\.\/?/, '')}`;
    result[specifier ?? ''] = path.resolve(dir, target);
  };
  const field = pkg.exports;
  if (field === undefined) {
    add(
      '.',
      pkg.module ?? pkg.main ?? (existsSync(path.join(dir, 'index.js')) ? 'index.js' : undefined),
    );
    return result;
  }
  const map =
    typeof field === 'object' &&
    field !== null &&
    !Array.isArray(field) &&
    Object.keys(field).some((key) => key.startsWith('.'))
      ? (field as Record<string, unknown>)
      : { '.': field };
  for (const [key, value] of Object.entries(map)) add(key, runtimeTarget(value));
  return result;
}
