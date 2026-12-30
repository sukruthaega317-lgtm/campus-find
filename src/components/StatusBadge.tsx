import { CheckCircle2, Compass, GitCompareArrows, SearchCheck } from 'lucide-react';
import type { ItemStatus } from '../lib/types.ts';

interface StatusBadgeProps {
  status: ItemStatus;
}

const STYLES: Record<ItemStatus, { classes: string; Icon: typeof Compass }> = {
  Lost: {
    classes: 'bg-rose-50 text-rose-800 border-rose-200',
    Icon: Compass,
  },
  Found: {
    classes: 'bg-blue-50 text-[#1D4ED8] border-blue-200',
    Icon: SearchCheck,
  },
  'Possible Match': {
    classes: 'bg-amber-50 text-amber-800 border-amber-200',
    Icon: GitCompareArrows,
  },
  Returned: {
    classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    Icon: CheckCircle2,
  },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const cfg = STYLES[status] ?? STYLES.Lost;
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold tracking-wide rounded border whitespace-nowrap shrink-0 ${cfg.classes}`}
    >
      <Icon className="w-3 h-3 shrink-0" strokeWidth={2} />
      {status}
    </span>
  );
}
