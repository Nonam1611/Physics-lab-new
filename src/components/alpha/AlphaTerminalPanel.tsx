import { useEffect, useRef, useState } from 'react';
import { Terminal } from 'lucide-react';
import {
  autocompleteCliInput,
  type TerminalLineKind,
  type TerminalLogLine,
} from '../../alpha/terminalCli';

interface AlphaTerminalPanelProps {
  lines: TerminalLogLine[];
  modelIds: string[];
  busy: boolean;
  betaDefaultOn: boolean;
  onExecute: (rawCommand: string) => void | Promise<void>;
  mode?: 'full' | 'docked';
}

function lineColor(kind: TerminalLineKind): string {
  switch (kind) {
    case 'cmd':
      return 'text-amber-300 font-medium';
    case 'pass':
      return 'text-emerald-400';
    case 'warn':
      return 'text-amber-400';
    case 'fail':
      return 'text-red-400';
    case 'dim':
      return 'text-slate-500';
    default:
      return 'text-slate-200';
  }
}

const QUICK_COMMANDS = [
  'help',
  'status',
  'engines',
  'pycheck double_pendulum',
  'bench a02_nbody_three_body',
  'verify --changed',
  'acceptance',
  'clear',
];

export function AlphaTerminalPanel({
  lines,
  modelIds,
  busy,
  betaDefaultOn,
  onExecute,
  mode = 'full',
}: AlphaTerminalPanelProps) {
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [lines]);

  const submitCommand = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    setHistory((prev) => [trimmed, ...prev.filter((item) => item !== trimmed)].slice(0, 60));
    setHistoryIdx(-1);
    setSuggestions([]);
    setInput('');
    await onExecute(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void submitCommand(input);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length === 0) return;
      const nextIdx = Math.min(historyIdx + 1, history.length - 1);
      setHistoryIdx(nextIdx);
      setInput(history[nextIdx]);
      setSuggestions([]);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIdx <= 0) {
        setHistoryIdx(-1);
        setInput('');
      } else {
        const nextIdx = historyIdx - 1;
        setHistoryIdx(nextIdx);
        setInput(history[nextIdx]);
      }
      setSuggestions([]);
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const res = autocompleteCliInput(input, modelIds);
      setInput(res.completed);
      setSuggestions(res.suggestions);
    }
  };

  if (mode === 'docked') {
    const latest = lines[lines.length - 1];
    return (
      <div className="border-t border-slate-800 bg-[#0A0E17] px-4 py-2.5">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-2 font-mono text-xs">
            <span className="shrink-0 text-amber-400">alpha@physics:~$</span>
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (suggestions.length > 0) setSuggestions([]);
              }}
              onKeyDown={handleKeyDown}
              placeholder='Type CLI command (e.g. "verify projectile --beta", "view terminal", "help")'
              className="min-w-0 flex-1 bg-transparent text-slate-100 placeholder:text-slate-600 focus:outline-none"
              aria-label="Alpha CLI command prompt"
            />
          </div>
          <div className="flex shrink-0 items-center gap-3 font-mono text-[11px]">
            {latest && (
              <span className={`hidden max-w-md truncate lg:inline ${lineColor(latest.kind)}`}>
                [{latest.ts}] {latest.text}
              </span>
            )}
            <button
              type="button"
              onClick={() => void submitCommand(input)}
              disabled={busy || !input.trim()}
              className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-200 hover:border-amber-500/60 hover:text-amber-300 disabled:opacity-40"
            >
              Run
            </button>
          </div>
        </div>
        {suggestions.length > 0 && (
          <div className="mx-auto mt-1.5 flex max-w-[1440px] flex-wrap gap-2 font-mono text-[11px] text-cyan-400">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  const parts = input.trimStart().split(/\s+/);
                  if (parts.length <= 1 && !/\s$/.test(input)) {
                    setInput(`${s} `);
                  } else {
                    const base = /\s$/.test(input) ? parts : parts.slice(0, -1);
                    setInput(`${[...base, s].join(' ')} `);
                  }
                  setSuggestions([]);
                  inputRef.current?.focus();
                }}
                className="hover:underline"
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <section
      className="flex h-[680px] flex-col overflow-hidden rounded-lg border border-slate-800 bg-[#0A0E17]"
      onClick={() => {
        if (window.getSelection()?.toString() === '') {
          inputRef.current?.focus();
        }
      }}
    >
      {/* Terminal pane top bar */}
      <div className="flex items-center justify-between border-b border-slate-800 bg-[#0E131D] px-4 py-2.5">
        <div className="flex items-center gap-2 font-mono text-xs text-slate-200">
          <Terminal className="h-3.5 w-3.5 text-amber-400" />
          <span>alpha-cli — automated physics verification shell</span>
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
          <span>Beta cross-check default: {betaDefaultOn ? 'ON' : 'OFF'}</span>
          {busy && <span className="text-amber-400">EXECUTING</span>}
        </div>
      </div>

      {/* Scrollable terminal log buffer */}
      <div
        ref={scrollRef}
        className="flex-1 space-y-1 overflow-y-auto px-4 py-3 font-mono text-[12.5px] leading-relaxed"
      >
        {lines.map((line) => (
          <div key={line.id} className="flex items-start gap-2.5 break-words">
            <span className="shrink-0 select-none text-[11px] text-slate-600 tabular">
              {line.ts}
            </span>
            <pre className={`min-w-0 flex-1 whitespace-pre-wrap font-mono ${lineColor(line.kind)}`}>
              {line.text}
            </pre>
          </div>
        ))}
      </div>

      {/* Tab completion row */}
      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-800/80 bg-[#0D1320] px-4 py-1.5 font-mono text-[11px]">
          <span className="text-slate-500">completions:</span>
          {suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const parts = input.trimStart().split(/\s+/);
                if (parts.length <= 1 && !/\s$/.test(input)) {
                  setInput(`${s} `);
                } else {
                  const base = /\s$/.test(input) ? parts : parts.slice(0, -1);
                  setInput(`${[...base, s].join(' ')} `);
                }
                setSuggestions([]);
                inputRef.current?.focus();
              }}
              className="text-cyan-400 hover:text-cyan-300 hover:underline"
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {/* Command input & quick trigger toolbar */}
      <div className="border-t border-slate-800 bg-[#0E131D] px-4 py-3">
        <div className="flex items-center gap-2 font-mono text-[13px]">
          <span className="shrink-0 select-none text-amber-400">alpha@physics:~$</span>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (suggestions.length > 0) setSuggestions([]);
            }}
            onKeyDown={handleKeyDown}
            placeholder='Enter command ("help", "verify projectile --beta", "verify --all")...'
            autoFocus
            className="min-w-0 flex-1 bg-transparent text-slate-100 placeholder:text-slate-600 focus:outline-none"
            aria-label="Alpha physics CLI command input"
          />
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void submitCommand(input);
            }}
            disabled={busy || !input.trim()}
            className="shrink-0 rounded border border-slate-700 bg-slate-900 px-3 py-1 font-mono text-xs text-slate-200 hover:border-amber-500/60 hover:text-amber-300 disabled:opacity-40 whitespace-nowrap"
          >
            Execute
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {QUICK_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void submitCommand(cmd);
              }}
              disabled={busy && cmd !== 'clear' && cmd !== 'help'}
              className="rounded border border-slate-800 bg-[#07090E] px-2 py-1 font-mono text-[11px] text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-100 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              {cmd}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
