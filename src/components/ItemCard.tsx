import { ArrowUpRight, GitCompareArrows } from 'lucide-react';
import { formatShortDate } from '../lib/api.ts';
import type { ItemDTO } from '../lib/types.ts';
import { ItemMedia } from './ItemMedia.tsx';
import { StatusBadge } from './StatusBadge.tsx';

interface ItemCardProps {
  item: ItemDTO;
  onSelect: (itemId: string) => void;
}

export function ItemCard({ item, onSelect }: ItemCardProps) {
  return (
    <article
      onClick={() => onSelect(item.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(item.id);
        }
      }}
      className="group bg-white rounded-xl border border-slate-200 overflow-hidden hover:border-[#2563EB]/50 hover:shadow-sm transition-all flex flex-col cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
        <ItemMedia
          src={item.imagePath}
          alt={item.title}
          category={item.category}
          className="w-full h-full group-hover:scale-[1.02] transition-transform duration-200"
        />
        <div className="absolute top-3 left-3">
          <StatusBadge status={item.status} />
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col">
        <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1.5 truncate">
          <span className="font-medium text-slate-700">{item.category}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{item.location}</span>
        </div>

        <h3 className="text-[15px] font-semibold text-[#142B4A] leading-snug mb-1.5 line-clamp-1 group-hover:text-[#2563EB] transition-colors">
          {item.title}
        </h3>

        <p className="text-xs text-slate-600 leading-relaxed line-clamp-2 mb-4">
          {item.description}
        </p>

        <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
          <div className="text-slate-500 truncate">
            <span className="font-medium text-slate-700">{item.reporter.fullName}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span className="tabular-nums">{formatShortDate(item.eventDate)}</span>
          </div>
          {item.possibleMatchCount > 0 && item.status !== 'Returned' ? (
            <span className="inline-flex items-center gap-1 text-amber-800 font-semibold shrink-0">
              <GitCompareArrows className="w-3.5 h-3.5" />
              <span className="tabular-nums">{item.possibleMatchCount}</span>
            </span>
          ) : (
            <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-[#2563EB] shrink-0 transition-colors" />
          )}
        </div>
      </div>
    </article>
  );
}
