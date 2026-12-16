import type { ComponentOverride, Curation, DesignSystemFile } from '@screen-builder/catalog';
import { globToRegExp } from './glob.ts';

/**
 * The catalog curation a `design-system.json` stands for: the components in the file's order, the glob
 * rules as anchored regular expressions and the overrides. A part is allowed only inside the component
 * that lists it, unless the overrides give it a containment of its own.
 */
export function toCuration(file: DesignSystemFile): Curation {
  const overrides: Record<string, ComponentOverride> = { ...file.curation.overrides };
  const parents = new Map<string, string[]>();
  for (const entry of file.components) {
    for (const part of entry.parts ?? []) {
      parents.set(part, [...(parents.get(part) ?? []), entry.name]);
    }
  }
  for (const [part, owners] of parents) {
    const existing = overrides[part];
    if (existing?.containment) continue;
    overrides[part] = { ...existing, containment: { parents: owners } };
  }
  return {
    components: file.components.map((entry) => entry.name),
    props: {
      dropInheritedFrom: file.curation.props.dropInheritedFrom,
      keepInherited: file.curation.props.keepInherited,
      dropMatching: file.curation.props.dropMatching.map(globToRegExp),
    },
    overrides,
  };
}
