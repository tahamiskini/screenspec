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
  /**
   * Reads a file, lets `decide` choose its new text (undefined leaves it alone) and writes that, as one step no
   * other writer of the same files can enter. `busy` when another writer held it too long: nothing is written.
   */
  update(
    name: string,
    decide: (current: string | undefined) => string | undefined,
  ): Promise<'done' | 'busy'>;
}

/** Builds a store with the shared rules (names, shape check, validation, versions) on top of raw files. */
export function createStore(
  files: ScreenFiles,
  validate: Validator | undefined,
  versionOf: (text: string) => string,
): ScreensStore {
  const check = validate ?? checkShape;
  // Saves of this store run one after another. `files.update` keeps other processes out.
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
    const text = stableStringify(spec);
    let conflict: StoreError | undefined;
    const outcome = await files.update(name, (current) => {
      const currentVersion = current === undefined ? undefined : versionOf(current);
      conflict = conflictWith(name, currentVersion, { expectedVersion, createOnly });
      return conflict ? undefined : text;
    });
    if (outcome === 'busy') {
      return err({
        code: 'busy',
        message: `Screen "${name}" is being saved by another program, so nothing was written. Try again.`,
      });
    }
    return conflict ? err(conflict) : ok({ issues: check(spec), version: versionOf(text) });
  }
}

/** Why a save's conditions don't hold for the version on disk, or undefined when they do. */
function conflictWith(
  name: string,
  currentVersion: string | undefined,
  { expectedVersion, createOnly }: SaveOptions,
): StoreError | undefined {
  if (createOnly && currentVersion !== undefined) {
    return { code: 'conflict', message: `Screen "${name}" already exists.`, currentVersion };
  }
  if (expectedVersion !== undefined && expectedVersion !== currentVersion) {
    return {
      code: 'conflict',
      message:
        currentVersion === undefined
          ? `Screen "${name}" no longer exists.`
          : `Screen "${name}" changed since version ${expectedVersion} was read.`,
      ...(currentVersion !== undefined && { currentVersion }),
    };
  }
  return undefined;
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
