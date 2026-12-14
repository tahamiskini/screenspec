/**
 * The key property of the scorer (ADR 31): the TSX that the exporter writes for a screen parses back into
 * that screen, so an agent that copies the export exactly scores 100 everywhere.
 */
import { toTsx, validate } from '@screen-builder/spec';
import { describe, expect, it } from 'vitest';
import { parseScreenTsx, scoreRun } from './index.ts';
import { designSystems, mantine, readGoldenTsx, readScreen } from './testing/design-systems.ts';

const goldens = ['login', 'shadcn-login', 'team-members'];

describe('golden TSX exports', () => {
  it.each(goldens)('%s parses back into its own spec', (name) => {
    const spec = readScreen(name);
    const design = designSystems[spec.designSystem.name];
    if (!design) throw new Error(`No test design system for ${spec.designSystem.name}`);
    expect(validate(spec, design.catalog)).toEqual([]);

    const { screen, issues } = parseScreenTsx(readGoldenTsx(name), design);
    const score = scoreRun(spec, screen, { catalog: design.catalog });

    expect(issues).toEqual([]);
    expect(score.differences).toEqual([]);
    expect(score).toMatchObject({ components: 100, props: 100, invalidProps: 100, spacing: 100 });
  });
});

describe('project-dashboard through the real exporter', () => {
  it('parses back into its own spec', async () => {
    const spec = readScreen('project-dashboard');
    const design = designSystems[spec.designSystem.name];
    if (!design) throw new Error(`No test design system for ${spec.designSystem.name}`);
    expect(validate(spec, design.catalog)).toEqual([]);
    const source = await toTsx(spec, design.componentMap.components, design.componentMap.stack);

    const { screen, issues } = parseScreenTsx(source, design);
    const score = scoreRun(spec, screen, { catalog: design.catalog });

    expect(issues).toEqual([]);
    expect(score.differences).toEqual([]);
    expect(score).toMatchObject({ components: 100, props: 100, invalidProps: 100, spacing: 100 });
  });

  it('parses back through the div-based stack of a design system without an emitter', async () => {
    const spec = readScreen('project-dashboard');
    const design = mantine;
    const source = await toTsx(spec, design.componentMap.components);

    const { screen } = parseScreenTsx(source, design);
    const score = scoreRun(spec, screen, { catalog: design.catalog });

    expect(score.differences).toEqual([]);
    expect(score).toMatchObject({ components: 100, props: 100, invalidProps: 100, spacing: 100 });
  });
});
