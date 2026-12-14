import type { QuarkScientificStatus } from '../types';

export function quarkStatusClasses(status: QuarkScientificStatus): string {
  switch (status) {
    case 'REFERENCE':
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
    case 'COMPUTED':
      return 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300';
    case 'APPROXIMATE':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-300';
    case 'CONCEPTUAL':
      return 'border-violet-500/40 bg-violet-500/15 text-violet-300';
    case 'UNVALIDATED':
    default:
      return 'border-rose-500/40 bg-rose-500/15 text-rose-300';
  }
}

export function QuarkStatusBadge({ status }: { status: QuarkScientificStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold whitespace-nowrap ${quarkStatusClasses(status)}`}
    >
      {status}
    </span>
  );
}
