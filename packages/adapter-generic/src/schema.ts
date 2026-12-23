import type { DesignSystemFile, StarterContent, StarterItem } from '@screen-builder/catalog';
import { z } from 'zod';
import { COMMIT_PATTERN, checkGitRef, checkGitUrl } from './git-url.ts';

const literal = z.union([z.string(), z.number(), z.boolean(), z.null()]);
const literals = z.record(z.string(), literal);
const names = z.array(z.string());
const identifier = z.string().regex(/^[A-Za-z][A-Za-z0-9]*$/, 'must be letters and digits only');

const importSpec = z.strictObject({
  from: z.string().min(1).optional(),
  name: z.string().min(1),
  member: z.string().min(1).optional(),
  kind: z.enum(['named', 'default']).optional(),
});

const starterContent: z.ZodType<StarterContent> = z.lazy(() =>
  z.strictObject({
    props: literals.optional(),
    slots: z.record(z.string(), z.array(starterItem)).optional(),
  }),
);

const starterItem: z.ZodType<StarterItem> = z.lazy(() =>
  z.union([
    z.string(),
    z.strictObject({
      component: z.string(),
      props: literals.optional(),
      slots: z.record(z.string(), z.array(starterItem)).optional(),
    }),
  ]),
);

const slotDef = z.strictObject({
  description: z.string().optional(),
  required: z.boolean().optional(),
  multiple: z.boolean().optional(),
  accepts: z.union([z.enum(['any', 'text']), z.strictObject({ components: names })]).optional(),
});

const override = z.strictObject({
  closeEnums: names.optional(),
  dropProps: names.optional(),
  slots: z.record(z.string(), slotDef).optional(),
  addSlots: z
    .record(
      z.string(),
      z.strictObject({
        description: z.string().optional(),
        required: z.boolean(),
        multiple: z.boolean(),
        accepts: z.union([z.enum(['any', 'text']), z.strictObject({ components: names })]),
      }),
    )
    .optional(),
  containment: z.strictObject({ parents: names.optional(), children: names.optional() }).optional(),
  description: z.string().optional(),
});

const componentEntry = z.strictObject({
  name: identifier,
  import: importSpec,
  category: z.string().optional(),
  inline: z.union([z.boolean(), z.strictObject({ unless: z.string().min(1) })]).optional(),
  preview: z
    .union([
      z.literal(false),
      z.strictObject({ props: literals.optional(), text: z.string().optional() }),
    ])
    .optional(),
  parts: names.optional(),
  starter: starterContent.optional(),
  bare: z.boolean().optional(),
});

/**
 * Zod schema of `design-system.json`, the parsed form of {@link DesignSystemFile}. It is browser safe: the
 * component map reads the same file in the builder. A type test keeps it in step with the type.
 */
export const designSystemSchema = z.strictObject({
  listed: z.boolean().optional(),
  source: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('folder'), path: z.string().min(1) }),
    z.strictObject({
      kind: z.literal('npm'),
      package: z.string().min(1),
      version: z.string().min(1),
    }),
    z.strictObject({
      kind: z.literal('git'),
      url: z.string().superRefine((url, context) => {
        const checked = checkGitUrl(url);
        if (!checked.ok) context.addIssue({ code: 'custom', message: checked.error });
      }),
      ref: z.string().refine(checkGitRef, 'must be a tag name'),
      commit: z.string().regex(COMMIT_PATTERN, 'must be the full commit SHA'),
    }),
  ]),
  components: z.array(componentEntry),
  curation: z.strictObject({
    props: z.strictObject({
      dropInheritedFrom: names,
      keepInherited: names,
      dropMatching: names,
    }),
    overrides: z.record(z.string(), override),
  }),
  theme: z
    .strictObject({
      provider: z.strictObject({ import: importSpec, props: literals.optional() }).optional(),
      css: names.optional(),
    })
    .optional(),
  spacing: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('flex') }),
    z.strictObject({
      kind: z.literal('component'),
      import: importSpec,
      gap: z.string().min(1),
      gapUnit: z.number().positive().optional(),
      direction: z
        .strictObject({ prop: z.string().min(1), row: z.string(), column: z.string() })
        .optional(),
    }),
  ]),
});

/** What the schema accepts, which must stay assignable to {@link DesignSystemFile}. */
export type ParsedDesignSystem = z.infer<typeof designSystemSchema>;

designSystemSchema satisfies z.ZodType<DesignSystemFile, unknown>;

/** Parses untrusted JSON as `design-system.json`. The messages name the field, e.g. `components[2].name: ...`. */
export function parseDesignSystem(
  json: unknown,
):
  | { readonly ok: true; readonly value: DesignSystemFile }
  | { readonly ok: false; readonly error: string } {
  const parsed = designSystemSchema.safeParse(json);
  if (parsed.success) return { ok: true, value: parsed.data as DesignSystemFile };
  const error = parsed.error.issues
    .map((issue) => `${formatPath(issue.path)}${issue.message}`)
    .join('\n');
  return { ok: false, error };
}

function formatPath(path: readonly PropertyKey[]): string {
  if (path.length === 0) return '';
  const text = path.reduce<string>(
    (text, key) =>
      typeof key === 'number' ? `${text}[${key}]` : `${text}${text ? '.' : ''}${String(key)}`,
    '',
  );
  return `${text}: `;
}
