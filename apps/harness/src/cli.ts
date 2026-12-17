import { parseReportArgs, parseRunArgs, USAGE } from './run-args.ts';
import { reportCommand } from './runner/report-command.ts';
import { rescoreCommand } from './runner/rescore-command.ts';
import { runCommand } from './runner/run-command.ts';
import { visualCommand } from './runner/visual-command.ts';

/** The accuracy harness command line (ADR 31): `pnpm harness run`, `report`, `rescore` and `visual`. */
async function main(argv: readonly string[]): Promise<number> {
  const [command, ...args] = argv;
  const today = new Date().toISOString().slice(0, 10);
  if (command === 'run') {
    const options = parseRunArgs(args, today);
    if (!options.ok) {
      console.error(options.error);
      return 2;
    }
    return runCommand(options.value);
  }
  if (command === 'report') {
    const out = parseReportArgs(args, today);
    if (!out.ok) {
      console.error(out.error);
      return 2;
    }
    return reportCommand(out.value);
  }
  if (command === 'rescore') {
    const out = parseReportArgs(args, today);
    if (!out.ok) {
      console.error(out.error);
      return 2;
    }
    return rescoreCommand(out.value);
  }
  if (command === 'visual') {
    const out = parseReportArgs(args, today);
    if (!out.ok) {
      console.error(out.error);
      return 2;
    }
    return visualCommand(out.value);
  }
  console.error(USAGE);
  return command === undefined || command === 'help' || command === '--help' ? 0 : 2;
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  },
);
