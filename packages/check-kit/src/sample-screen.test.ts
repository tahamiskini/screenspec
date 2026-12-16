import type { Catalog } from '@screen-builder/catalog';
import { STACK, validate, walkSpec } from '@screen-builder/spec';
import { describe, expect, it } from 'vitest';
import { sampleScreen, usedComponents } from './sample-screen.ts';
import { catalog, def, fixtureMap } from './testing/fixtures.ts';

describe('sampleScreen', () => {
  it('is valid and uses every component, parts inside their parents', () => {
    const { spec, results } = sampleScreen(catalog, fixtureMap());
    expect(results).toEqual([]);
    expect(validate(spec, catalog)).toEqual([]);
    const used = usedComponents(spec);
    for (const name of Object.keys(catalog.components)) expect(used).toContain(name);
  });

  it('holds a row and a column stack, each with components', () => {
    const { spec } = sampleScreen(catalog, fixtureMap());
    const stacks: { direction: unknown; children: number }[] = [];
    walkSpec(spec, {
      node: (node) => {
        if (node.component === STACK) {
          stacks.push({
            direction: node.props?.direction,
            children: node.slots?.children?.length ?? 0,
          });
        }
      },
    });
    expect(stacks.map((s) => s.direction)).toEqual(expect.arrayContaining(['row', 'column']));
    expect(stacks.every((s) => s.children > 0)).toBe(true);
  });

  it('starts each component from the map starter', () => {
    const map = fixtureMap({ Button: { starter: { props: { variant: 'outline' } } } });
    const { spec } = sampleScreen(catalog, map);
    expect(JSON.stringify(spec)).toContain('"variant":"outline"');
  });

  it('reports a component it cannot place instead of throwing', () => {
    const stuck: Catalog = {
      ...catalog,
      components: {
        ...catalog.components,
        Stuck: {
          ...def('Card'),
          name: 'Stuck',
          props: {
            handler: {
              type: { kind: 'opaque', reason: 'callback', tsType: '() => void' },
              required: true,
              origin: { declaredIn: 'StuckProps', inherited: false },
            },
          },
        },
      },
    };
    const { spec, results } = sampleScreen(stuck, fixtureMap());
    expect(results).toEqual([
      expect.objectContaining({ stage: 'export', component: 'Stuck', status: 'fail' }),
    ]);
    expect(results[0]?.fix).toBeTruthy();
    expect(validate(spec, stuck)).toEqual([]);
    expect(usedComponents(spec)).not.toContain('Stuck');
  });
});
