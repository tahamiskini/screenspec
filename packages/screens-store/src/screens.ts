import { err, ok, type Result, stableStringify } from '@screen-builder/catalog';
import { checkShape, type Spec } from '@screen-builder/spec';
import {
  type SavedScreen,
  type SaveOptions,
  SCREEN_NAME,
  type ScreenSummary,
  type ScreensStore,
  type StoreError,
  type Validator,
} from './store.ts';

/** Raw storage of screen file text, by screen name. Names are already checked. */
export interface ScreenFiles {
  names(): Promise<string[]>;
  /** The file text, or undefined when there is no such screen. */
  read(name: string): Promise<string | undefined>;
  write(name: string, text: string): Promise<void>;
}

/** Builds a store with the shared rules (names, shape check, validation, versions) on top of raw files. */
export function createStore(
  files: ScreenFiles,
  validate: Validator | undefined,
  versionOf: (text: string) => string,
): ScreensStore {
  const check = validate ?? checkShape;
  // Saves run one after another, so a version check and its write can't interleave with another save.
  let queue: Promise<unknown> = Promise.resolve();

  const load: ScreensStore['load'] = async (name) => {
    const checked = checkName(name);
    if (!checked.ok) {
      return checked;
    }
    const text = await files.read(name);
    return text === undefined
      ? err({ code: 'not_found', message: `There is no screen "${name}".` })
      : parseScreen(name, text, check, versionOf(text));
  };

  return {
    load,

    async list() {
      const names = (await files.names()).filter((name) => SCREEN_NAME.test(name)).sort();
      const summaries: ScreenSummary[] = [];
      for (const name of names) {
        const loaded = await load(name);
        if (loaded.ok) {
          const { spec, issues } = loaded.value;
          summaries.push({
            name,
            title: spec.name,
            layout: spec.layout,
            designSystem: spec.designSystem,
            issueCount: issues.length,
            version: loaded.value.version,
          });
        }
      }
      return summaries;
    },

    save(name, spec, options = {}) {
      const run = queue.then(() => saveOne(name, spec, options));
      queue = run.catch(() => undefined);
      return run;
    },
  };

  async function saveOne(
    name: string,
    spec: unknown,
    { expectedVersion, createOnly }: SaveOptions,
  ): ReturnType<ScreensStore['save']> {
    const checked = checkName(name);
    if (!checked.ok) {
      return checked;
    }
    const shapeIssues = checkShape(spec);
    if (shapeIssues.length > 0) {
      return err({
        code: 'invalid_shape',
        message: 'This is not a screen spec.',
        issues: shapeIssues,
      });
    }
    const current = await files.read(name);
    const currentVersion = current === undefined ? undefined : versionOf(current);
    if (createOnly && currentVersion !== undefined) {
      return err({
        code: 'conflict',
        message: `Screen "${name}" already exists.`,
        currentVersion,
      });
    }
    if (expectedVersion !== undefined && expectedVersion !== currentVersion) {
      return err({
        code: 'conflict',
        message:
          currentVersion === undefined
            ? `Screen "${name}" no longer exists.`
            : `Screen "${name}" changed since version ${expectedVersion} was read.`,
        ...(currentVersion !== undefined && { currentVersion }),
      });
    }
    const text = stableStringify(spec);
    await files.write(name, text);
    return ok({ issues: check(spec), version: versionOf(text) });
  }
}

/** Checks a screen name. */
export function checkName(name: string): Result<string, StoreError> {
  return SCREEN_NAME.test(name)
    ? ok(name)
    : err({
        code: 'invalid_name',
        message: `"${name}" is not a valid screen name: use lowercase letters, digits and dashes, e.g. "login-page".`,
      });
}

function parseScreen(
  name: string,
  text: string,
  validate: Validator,
  version: string,
): Result<SavedScreen, StoreError> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    return err({
      code: 'invalid_json',
      message: `Screen "${name}" is not valid JSON: ${(error as Error).message}`,
    });
  }
  const shapeIssues = checkShape(json);
  if (shapeIssues.length > 0) {
    return err({
      code: 'invalid_shape',
      message: `Screen "${name}" is not a screen spec.`,
      issues: shapeIssues,
    });
  }
  return ok({ name, spec: json as Spec, version, issues: validate(json) });
}
