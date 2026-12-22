import { type ReactNode, useEffect } from 'react';
import { cancelNpmDraft } from '../design-systems-queries.ts';
import { Button } from '../ui/button.tsx';
import { DesignSystemsShell } from './DesignSystemsShell.tsx';
import { exportKey, listedExports } from './draft-file.ts';
import { PreviewThemeProvider } from './preview.tsx';
import { StepCheck } from './StepCheck.tsx';
import { canReadSource, readFor, StepFind } from './StepFind.tsx';
import { StepPick } from './StepPick.tsx';
import { StepProps } from './StepProps.tsx';
import { StepSpacing } from './StepSpacing.tsx';
import { StepTheme } from './StepTheme.tsx';
import { renderResults, useCheckAndSave } from './use-check-and-save.ts';
import { useReadLibrary } from './use-read-library.ts';
import { STEPS, useWizard } from './use-wizard.ts';
import { StepRail } from './wizard-parts.tsx';

/** `/design-systems/new`: the six steps of adding a design system from a library folder, a git tag or an npm package (ADR 34, ADR 36). */
export function WizardPage() {
  const { state, dispatch, derived } = useWizard();
  const reader = useReadLibrary(dispatch);
  const { step, found } = state;
  const { model, choices } = derived;

  const chosen = (found?.inspection.exports ?? []).filter((entry) =>
    state.selected.includes(exportKey(entry)),
  );
  const rendered = renderResults(
    chosen.map((entry) => entry.name),
    (name) => {
      const entry = chosen.find((candidate) => candidate.name === name);
      return entry ? derived.reports[exportKey(entry)] : undefined;
    },
    state.name,
  );
  const checks = useCheckAndSave(state.name, model?.file, rendered, step === STEPS.length);

  const read = readFor(state);
  const canRead = canReadSource(state) && !reader.pending;
  const providerModule = found?.inspection.providers.find(
    (candidate) => candidate.name === state.theme.provider,
  )?.module;
  const failing = checks.results.filter((result) => result.status === 'fail' && result.component);
  const failingNames = [...new Set(failing.map((result) => result.component))];

  // The draft folder an npm install made, until it is saved: leaving the wizard (or installing another
  // package) deletes it and restores pnpm-lock.yaml. Cancelling a saved design system does nothing.
  const npmDraft = found?.link.npm ? found.name : undefined;
  // Effect: tells the dev server to throw the draft away when the wizard is left, which only the server can do
  useEffect(() => {
    if (!npmDraft) return;
    return () => void cancelNpmDraft(npmDraft);
  }, [npmDraft]);

  function readSource(alsoInstall?: readonly string[]) {
    if (state.source === 'npm') {
      return reader.readNpm(
        state.name.trim(),
        state.npmPackage.trim(),
        state.npmVersion,
        alsoInstall,
      );
    }
    return state.source === 'git'
      ? reader.readGit(state.name.trim(), state.gitUrl.trim(), state.gitTag)
      : reader.read(state.name.trim(), state.path.trim());
  }

  async function next() {
    if (step === 1 && !read) {
      if (!(await readSource())) return;
    }
    dispatch({ type: 'step', step: step + 1 });
  }

  const nextDisabled = step === 1 ? !canRead && !read : step === 3 && state.selected.length === 0;

  let body: ReactNode;
  if (step === 1 || !found || !model || !choices) {
    body = (
      <StepFind
        state={state}
        dispatch={dispatch}
        status={{
          pending: reader.pending,
          error: reader.error,
          errorCode: reader.errorCode,
          installLines: reader.installLines,
          read: () => void readSource(),
          readWithPeers: (names) => void readSource(names),
        }}
      />
    );
  } else if (step === 2) {
    body = (
      <StepTheme
        state={state}
        dispatch={dispatch}
        reports={derived.reports}
        themeKey={derived.themeKey}
      />
    );
  } else if (step === 3) {
    body = (
      <StepPick
        state={state}
        dispatch={dispatch}
        reports={derived.reports}
        themeKey={derived.themeKey}
      />
    );
  } else if (step === 4) {
    body = (
      <StepProps state={state} dispatch={dispatch} model={model} openCounts={derived.openCounts} />
    );
  } else if (step === 5) {
    body = <StepSpacing state={state} dispatch={dispatch} choices={choices} />;
  } else {
    body = (
      <StepCheck name={state.name} order={chosen.map((entry) => entry.name)} checks={checks} />
    );
  }

  const aside = found ? `${state.name} · ${found.link.sourcePath}` : '/design-systems/new';

  return (
    <DesignSystemsShell
      title="Add design system"
      back={{ href: '/design-systems', label: 'Design systems' }}
      aside={aside}
    >
      <div className="flex min-h-0 flex-1">
        <StepRail
          step={step}
          reachable={found ? STEPS.length : 1}
          onStep={(next) => dispatch({ type: 'step', step: next })}
        >
          {step === STEPS.length ? (
            <>Saving writes design-systems/{state.name}/ and runs extract.</>
          ) : step === 1 ? (
            state.source === 'npm' ? (
              'The install makes a draft folder. Leaving now discards your answers and deletes it.'
            ) : (
              'Nothing is written until the last step. Leaving now discards your answers.'
            )
          ) : (
            'Nothing is written until the last step.'
          )}
        </StepRail>
        <div className="flex min-w-0 flex-1 flex-col">
          <main className="flex-1 overflow-auto px-8 pt-6 pb-8">
            <div className="max-w-[960px]">
              {found && choices ? (
                <PreviewThemeProvider
                  value={{
                    link: found.link,
                    library: {
                      name: found.name,
                      modules: [
                        ...new Set([
                          ...listedExports(found.inspection).map((entry) => entry.module),
                          ...(providerModule ? [providerModule] : []),
                        ]),
                      ],
                      ...(state.frameFile
                        ? { frame: { file: state.frameFile, version: state.frameVersion } }
                        : {}),
                    },
                    theme: state.theme,
                    providerModule,
                    themeKey: derived.themeKey,
                    report: (key, report) =>
                      dispatch({ type: 'report', themeKey: derived.themeKey, key, report }),
                  }}
                >
                  {body}
                </PreviewThemeProvider>
              ) : (
                body
              )}
            </div>
          </main>
          <footer className="flex h-[60px] flex-none items-center justify-between gap-3 border-t border-ink bg-background px-8">
            <Button
              disabled={step === 1}
              onClick={() => dispatch({ type: 'step', step: step - 1 })}
            >
              Back
            </Button>
            <span className="flex-1 pr-2 text-right text-xs text-muted-foreground">
              {step === STEPS.length && failingNames.length > 0
                ? `Save anyway: ${failingNames.length} failing component${failingNames.length === 1 ? '' : 's'} (${failingNames.join(', ')}) will be marked.`
                : `Step ${step} of ${STEPS.length}`}
            </span>
            {step === STEPS.length ? (
              <Button
                variant="highlight"
                disabled={!checks.check.data || checks.save.isPending || checks.save.isSuccess}
                onClick={checks.saveNow}
              >
                {checks.save.isSuccess
                  ? 'Saved'
                  : checks.save.isPending
                    ? 'Saving…'
                    : 'Save design system'}
              </Button>
            ) : (
              <Button disabled={nextDisabled || reader.pending} onClick={() => void next()}>
                {reader.pending ? 'Reading…' : 'Next'}
              </Button>
            )}
          </footer>
        </div>
      </div>
    </DesignSystemsShell>
  );
}
