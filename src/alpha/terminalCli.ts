export type TerminalLineKind = 'cmd' | 'info' | 'pass' | 'warn' | 'fail' | 'dim';

export interface TerminalLogLine {
  id: string;
  ts: string;
  kind: TerminalLineKind;
  text: string;
}

export type AlphaTerminalView =
  | 'terminal'
  | 'matrix'
  | 'inspector'
  | 'polyglot'
  | 'telemetry'
  | 'audit'
  | 'suite';

export type ParsedCliCommand =
  | { type: 'empty' }
  | { type: 'help' }
  | { type: 'clear' }
  | { type: 'exit' }
  | { type: 'logout' }
  | { type: 'status' }
  | { type: 'acceptance' }
  | { type: 'audit' }
  | { type: 'engines' }
  | { type: 'pycheck'; modelId: string }
  | { type: 'bench'; modelId: string; iterations?: number }
  | { type: 'view'; target: AlphaTerminalView }
  | { type: 'list'; filter?: string }
  | { type: 'inspect'; modelId: string }
  | { type: 'beta'; modelId: string; enabled: boolean }
  | { type: 'telemetry'; clear: boolean }
  | {
      type: 'verify';
      mode: 'single' | 'all' | 'changed';
      modelId?: string;
      enableBeta?: boolean;
      repeatRuns?: number;
    }
  | { type: 'unknown'; raw: string; error: string };

const KNOWN_COMMANDS = [
  'help',
  'status',
  'list',
  'verify',
  'inspect',
  'beta',
  'engines',
  'polyglot',
  'pycheck',
  'bench',
  'telemetry',
  'acceptance',
  'audit',
  'view',
  'clear',
  'logout',
  'exit',
] as const;

const KNOWN_VIEWS: AlphaTerminalView[] = [
  'terminal',
  'matrix',
  'inspector',
  'polyglot',
  'telemetry',
  'audit',
  'suite',
];

export function formatTerminalTime(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function parseCliInput(rawInput: string): ParsedCliCommand {
  const trimmed = rawInput.trim();
  if (!trimmed) return { type: 'empty' };

  const tokens = trimmed.split(/\s+/);
  const cmd = tokens[0].toLowerCase();
  const rest = tokens.slice(1);

  if (cmd === 'help' || cmd === '?') return { type: 'help' };
  if (cmd === 'clear' || cmd === 'cls') return { type: 'clear' };
  if (cmd === 'exit' || cmd === 'quit') return { type: 'exit' };
  if (cmd === 'logout') return { type: 'logout' };
  if (cmd === 'status' || cmd === 'stats') return { type: 'status' };
  if (cmd === 'acceptance' || cmd === 'test') return { type: 'acceptance' };
  if (cmd === 'audit') return { type: 'audit' };
  if (cmd === 'engines' || cmd === 'polyglot') return { type: 'engines' };

  if (cmd === 'pycheck') {
    if (!rest[0]) {
      return { type: 'unknown', raw: trimmed, error: 'Usage: pycheck <modelId>' };
    }
    return { type: 'pycheck', modelId: rest[0] };
  }

  if (cmd === 'bench' || cmd === 'benchmark') {
    const modelId = rest.find((t) => !t.startsWith('-'));
    if (!modelId) {
      return { type: 'unknown', raw: trimmed, error: 'Usage: bench <modelId> [--n=20]' };
    }
    let iterations: number | undefined;
    for (const tok of rest) {
      if (tok.startsWith('--n=')) {
        const parsed = Number(tok.slice(4));
        if (!Number.isFinite(parsed) || parsed < 3 || parsed > 60) {
          return { type: 'unknown', raw: trimmed, error: 'Invalid iterations: --n=<3..60>' };
        }
        iterations = Math.floor(parsed);
      }
    }
    return { type: 'bench', modelId, iterations };
  }

  if (cmd === 'view') {
    const t = rest[0]?.toLowerCase() as AlphaTerminalView | undefined;
    if (!t || !KNOWN_VIEWS.includes(t)) {
      return {
        type: 'unknown',
        raw: trimmed,
        error: `Usage: view <${KNOWN_VIEWS.join('|')}>`,
      };
    }
    return { type: 'view', target: t };
  }

  if (cmd === 'list' || cmd === 'ls') {
    return { type: 'list', filter: rest.join(' ').trim() || undefined };
  }

  if (cmd === 'inspect' || cmd === 'show') {
    if (!rest[0]) {
      return { type: 'unknown', raw: trimmed, error: 'Usage: inspect <modelId>' };
    }
    return { type: 'inspect', modelId: rest[0] };
  }

  if (cmd === 'beta') {
    const modelId = rest[0];
    const flag = rest[1]?.toLowerCase();
    if (!modelId || (flag !== 'on' && flag !== 'off')) {
      return { type: 'unknown', raw: trimmed, error: 'Usage: beta <modelId> <on|off>' };
    }
    return { type: 'beta', modelId, enabled: flag === 'on' };
  }

  if (cmd === 'telemetry') {
    const clear = rest.includes('--clear');
    return { type: 'telemetry', clear };
  }

  if (cmd === 'verify' || cmd === 'run') {
    let mode: 'single' | 'all' | 'changed' | null = null;
    let modelId: string | undefined;
    let enableBeta: boolean | undefined;
    let repeatRuns: number | undefined;

    for (const tok of rest) {
      if (tok === '--all') {
        mode = 'all';
      } else if (tok === '--changed' || tok === '--retest') {
        mode = 'changed';
      } else if (tok === '--beta') {
        enableBeta = true;
      } else if (tok === '--no-beta') {
        enableBeta = false;
      } else if (tok.startsWith('--n=')) {
        const parsed = Number(tok.slice(4));
        if (!Number.isFinite(parsed) || parsed < 2 || parsed > 30) {
          return {
            type: 'unknown',
            raw: trimmed,
            error: 'Invalid repeat count: --n=<2..30>',
          };
        }
        repeatRuns = Math.floor(parsed);
      } else if (tok.startsWith('-')) {
        return {
          type: 'unknown',
          raw: trimmed,
          error: `Unknown flag "${tok}". Supported: --all, --changed, --beta, --no-beta, --n=<2..30>`,
        };
      } else if (!modelId) {
        modelId = tok;
        mode = mode ?? 'single';
      }
    }

    if (!mode) {
      return {
        type: 'unknown',
        raw: trimmed,
        error: 'Usage: verify <modelId|--all|--changed> [--beta|--no-beta] [--n=10]',
      };
    }

    return { type: 'verify', mode, modelId, enableBeta, repeatRuns };
  }

  return {
    type: 'unknown',
    raw: trimmed,
    error: `Unknown command "${cmd}". Type "help" for available commands.`,
  };
}

export function autocompleteCliInput(
  rawInput: string,
  modelIds: string[]
): { completed: string; suggestions: string[] } {
  const leading = rawInput.trimStart();
  const hasTrailingSpace = /\s$/.test(rawInput);
  const parts = leading ? leading.split(/\s+/) : [];

  if (parts.length === 0 || (parts.length === 1 && !hasTrailingSpace)) {
    const prefix = (parts[0] ?? '').toLowerCase();
    const matches = KNOWN_COMMANDS.filter((c) => c.startsWith(prefix));
    if (matches.length === 1) {
      return { completed: `${matches[0]} `, suggestions: [] };
    }
    return { completed: rawInput, suggestions: matches };
  }

  const cmd = parts[0].toLowerCase();
  const argPrefix = hasTrailingSpace ? '' : parts[parts.length - 1];

  if (cmd === 'view') {
    const matches = KNOWN_VIEWS.filter((v) => v.startsWith(argPrefix.toLowerCase()));
    if (matches.length === 1) {
      return { completed: `view ${matches[0]}`, suggestions: [] };
    }
    return { completed: rawInput, suggestions: matches };
  }

  if (cmd === 'verify' || cmd === 'inspect' || cmd === 'beta' || cmd === 'pycheck' || cmd === 'bench') {
    if (argPrefix.startsWith('--')) {
      const flags =
        cmd === 'bench'
          ? ['--n=20', '--n=40']
          : ['--all', '--changed', '--beta', '--no-beta', '--n=10'];
      const matches = flags.filter((f) => f.startsWith(argPrefix));
      if (matches.length === 1) {
        const prefixSlice = hasTrailingSpace ? parts : parts.slice(0, -1);
        return { completed: `${[...prefixSlice, matches[0]].join(' ')} `, suggestions: [] };
      }
      return { completed: rawInput, suggestions: matches };
    }

    const matches = modelIds.filter((id) =>
      id.toLowerCase().startsWith(argPrefix.toLowerCase())
    );
    if (matches.length === 1) {
      const prefixSlice = hasTrailingSpace ? parts : parts.slice(0, -1);
      return { completed: `${[...prefixSlice, matches[0]].join(' ')} `, suggestions: [] };
    }
    return { completed: rawInput, suggestions: matches.slice(0, 12) };
  }

  return { completed: rawInput, suggestions: [] };
}

export const CLI_HELP_LINES: string[] = [
  'Alpha Physics Verification CLI — Commands:',
  '  status                               Show catalog summary & web telemetry totals',
  '  list [passed|failed|warn|retest|beta|<q>]  Filter 139 registered physics models',
  '  verify <modelId> [--beta] [--n=N]    Run A1..A6 verification on a single model',
  '  verify --changed [--beta] [--n=N]    Verify models modified or pending retest',
  '  verify --all [--beta] [--n=N]        Queue full verification across all 139 models',
  '  inspect <modelId>                    Print module verdicts, formulas & focus panel',
  '  beta <modelId> <on|off>              Persist deep Beta solver toggle for model',
  '  engines                              Inspect TS / Python 3.11 / C++17 / Rust runtimes',
  '  pycheck <modelId>                    Cross-check TypeScript vs Python 3.11 contract',
  '  bench <modelId> [--n=20]             Benchmark TS vs Python vs Native C++ latency',
  '  telemetry [--clear]                  Show or reset anonymized web user telemetry',
  '  acceptance                           Execute all 12 automated acceptance checks',
  '  audit                                Display recent admin & pipeline audit entries',
  '  view <terminal|matrix|inspector|polyglot|telemetry|audit|suite>  Switch view',
  '  clear | logout | exit                Clear scrollback, lock session, or return to lab',
];
