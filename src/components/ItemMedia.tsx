import { useState } from 'react';
import {
  Backpack,
  BookOpen,
  CreditCard,
  KeyRound,
  Package,
  Smartphone,
  Wallet,
} from 'lucide-react';
import type { ItemCategory } from '../lib/types.ts';

interface ItemMediaProps {
  src: string;
  alt: string;
  category: ItemCategory;
  className?: string;
}

const CATEGORY_META: Record<
  ItemCategory,
  { bg: string; iconColor: string; Icon: typeof Package }
> = {
  'ID Card': { bg: 'from-blue-50 to-slate-100', iconColor: 'text-[#2563EB]', Icon: CreditCard },
  Books: { bg: 'from-slate-100 to-blue-50', iconColor: 'text-[#142B4A]', Icon: BookOpen },
  Electronics: { bg: 'from-sky-50 to-slate-100', iconColor: 'text-[#2563EB]', Icon: Smartphone },
  Wallet: { bg: 'from-amber-50/70 to-slate-100', iconColor: 'text-[#142B4A]', Icon: Wallet },
  Bags: { bg: 'from-indigo-50/70 to-slate-100', iconColor: 'text-[#142B4A]', Icon: Backpack },
  Keys: { bg: 'from-slate-100 to-blue-50', iconColor: 'text-[#2563EB]', Icon: KeyRound },
  Other: { bg: 'from-slate-50 to-slate-200/70', iconColor: 'text-slate-600', Icon: Package },
};

export function ItemMedia({ src, alt, category, className = '' }: ItemMediaProps) {
  const [failed, setFailed] = useState(false);
  const meta = CATEGORY_META[category] ?? CATEGORY_META.Other;
  const Icon = meta.Icon;

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br ${meta.bg} text-center select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        <div className="w-12 h-12 rounded-xl bg-white/90 border border-slate-200/80 flex items-center justify-center mb-2">
          <Icon className={`w-6 h-6 ${meta.iconColor}`} strokeWidth={1.75} />
        </div>
        <span className="text-xs font-medium text-slate-600 px-3 truncate max-w-full">
          {category}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover bg-slate-100 ${className}`}
    />
  );
}
