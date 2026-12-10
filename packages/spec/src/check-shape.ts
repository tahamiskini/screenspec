import type { SpecIssue } from './issues.ts';
import type { Spec } from './types.ts';

/**
 * Checks that untrusted JSON has the shape of a spec before it is validated against a catalog.
 * Returns every shape problem found.
 */
export function checkShape(input: unknown): SpecIssue[] {
  const issues: SpecIssue[] = [];
  const fail = (path: string, message: string, got?: unknown) => {
    issues.push({ path, code: 'invalid_shape', message, ...(got === undefined ? {} : { got }) });
  };

  if (!isRecord(input)) {
    fail('', 'A spec must be a JSON object.', input);
    return issues;
  }
  if (input.specVersion !== 1) {
    fail('specVersion', 'specVersion must be 1.', input.specVersion);
  }
  const ds = input.designSystem;
  if (!isRecord(ds) || typeof ds.name !== 'string' || typeof ds.version !== 'string') {
    fail('designSystem', 'designSystem must be { name: string, version: string }.', ds);
  }
  if (typeof input.name !== 'string' || input.name === '') {
    fail('name', 'name must be a non-empty string.', input.name);
  }
  if (typeof input.layout !== 'string') {
    fail('layout', 'layout must be a string, e.g. "single-column".', input.layout);
  }
  if (!isRecord(input.regions)) {
    fail('regions', 'regions must be an object of region name to a list of items.', input.regions);
    return issues;
  }
  for (const [region, items] of Object.entries(input.regions)) {
    checkItems(items, `regions.${region}`, fail);
  }
  return issues;
}

/** Narrows input to `Spec` when it has no shape issues. */
export function isSpecShape(input: unknown): input is Spec {
  return checkShape(input).length === 0;
}

type Fail = (path: string, message: string, got?: unknown) => void;

function checkItems(items: unknown, path: string, fail: Fail): void {
  if (!Array.isArray(items)) {
    fail(path, 'Must be a list of text and component nodes.', items);
    return;
  }
  items.forEach((item, index) => {
    const at = `${path}[${index}]`;
    if (typeof item === 'string') {
      return;
    }
    if (!isRecord(item)) {
      fail(at, 'Each item must be text or a node { component, props?, slots? }.', item);
      return;
    }
    if (typeof item.component !== 'string') {
      fail(`${at}.component`, 'A node needs a component name.', item.component);
    }
    if (item.id !== undefined && typeof item.id !== 'string') {
      fail(`${at}.id`, 'id must be a string.', item.id);
    }
    if (item.props !== undefined && !isRecord(item.props)) {
      fail(`${at}.props`, 'props must be an object of plain values.', item.props);
    }
    if (item.slots !== undefined) {
      if (!isRecord(item.slots)) {
        fail(`${at}.slots`, 'slots must be an object of slot name to a list of items.', item.slots);
      } else {
        for (const [slot, children] of Object.entries(item.slots)) {
          checkItems(children, `${at}.slots.${slot}`, fail);
        }
      }
    }
    for (const key of Object.keys(item)) {
      if (!['id', 'component', 'props', 'slots'].includes(key)) {
        fail(`${at}.${key}`, `Unknown key "${key}". Put settings in props and content in slots.`);
      }
    }
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
