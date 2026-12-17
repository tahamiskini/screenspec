import { IconCheck, IconCircleDashed } from '@tabler/icons-react';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import type { State } from '../design-systems-api.ts';
import { cn } from '../ui/cn.ts';
import { STEPS } from './use-wizard.ts';

/**
 * The six steps as a list of buttons: the current one is marked `aria-current="step"` with a green bar and
 * a green number, finished ones show their number in ink. `reachable` is the furthest step that can be
 * opened, so a step whose answers are missing stays out of reach.
 */
export function StepRail({
  step,
  reachable,
  onStep,
  children,
}: {
  step: number;
  reachable: number;
  onStep: (step: number) => void;
  children?: ReactNode;
}) {
  return (
    <nav
      aria-label="Steps"
      className="flex w-[248px] flex-none flex-col border-r border-ink bg-panel py-5"
    >
      <h2 className="px-5 pb-2.5 font-mono text-[11px] font-semibold text-muted-foreground">
        STEPS
      </h2>
      <ol>
        {STEPS.map((item, index) => {
          const number = index + 1;
          const current = number === step;
          const done = number < step;
          return (
            <li key={item.title}>
              <button
                type="button"
                aria-current={current ? 'step' : undefined}
                disabled={number > reachable}
                onClick={() => onStep(number)}
                className={cn(
                  'flex w-full cursor-pointer items-center gap-2.5 border-l-[3px] border-transparent px-5 py-[9px] text-left text-[13.5px] outline-none hover:bg-desk focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent',
                  current && 'border-primary bg-paper font-semibold',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'grid size-[22px] flex-none place-items-center rounded-full border border-ink bg-panel font-mono text-[11px] font-medium',
                    done && 'bg-ink text-paper',
                    current && 'border-primary bg-primary text-primary-foreground',
                  )}
                >
                  {done ? <IconCheck size={12} stroke={2.4} /> : number}
                </span>
                <span>
                  {item.title}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {item.hint}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {children && (
        <p className="mx-5 mt-auto border-t border-ink/25 pt-3 text-xs text-muted-foreground">
          {children}
        </p>
      )}
    </nav>
  );
}

/**
 * One of a component's four states (found, types read, import resolves, renders). A met state is an ink
 * outline with a check. One that is not met, or not known yet, is dashed and muted, never red: "not yet" is
 * not an error (ADR 34). `reason` becomes the badge's title.
 */
export function StateBadge({ label, state }: { label: string; state: State }) {
  const met = state.met === true;
  return (
    <span
      title={state.reason}
      data-met={String(state.met)}
      className={cn(
        'inline-flex h-5 items-center gap-1 rounded-full border px-[7px] text-[11px] font-medium',
        met
          ? 'border-ink bg-panel'
          : 'border-dashed border-region bg-transparent text-muted-foreground',
      )}
    >
      {met ? (
        <IconCheck size={11} stroke={2.4} aria-hidden />
      ) : (
        <IconCircleDashed size={11} stroke={2.4} aria-hidden />
      )}
      {label}
      {!met && (
        <span className="sr-only">
          {state.met === 'unknown' ? ' (not checked yet)' : ' (not met)'}
        </span>
      )}
    </span>
  );
}

/** A small section title in a step. */
export function SectionHead({ className, ...props }: ComponentPropsWithRef<'h2'>) {
  return (
    <h2
      className={cn('mt-[22px] mb-2 text-[13px] font-semibold first:mt-0', className)}
      {...props}
    />
  );
}

/** A panel with an ink outline. */
export function Card({ className, ...props }: ComponentPropsWithRef<'div'>) {
  return (
    <div
      className={cn('rounded-sm border border-ink bg-panel px-4 py-3.5', className)}
      {...props}
    />
  );
}

/** The step's title and the sentence under it. */
export function StepHeading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h2 className="mb-1 text-[17px] leading-tight font-semibold">{title}</h2>
      <p className="mb-[18px] max-w-[72ch] text-[13px] text-muted-foreground">{children}</p>
    </>
  );
}

/** Mono text for names, paths and code in a sentence. */
export function Code({ className, ...props }: ComponentPropsWithRef<'code'>) {
  return (
    <code className={cn('rounded-sm bg-desk/70 px-1 font-mono text-xs', className)} {...props} />
  );
}
