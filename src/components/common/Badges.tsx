import type { CompatibilityStatus, ConfidenceLevel, ModelCategory } from '@/schemas';
import type { Locale } from '@/types';
import { TRANSLATIONS } from '@/i18n/translations';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  FlaskConical,
  HelpCircle,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/utils/cn';

const STATUS_STYLES: Record<CompatibilityStatus, string> = {
  comfortable:
    'border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  runnable: 'border-cyan-500/35 bg-cyan-500/12 text-cyan-700 dark:text-cyan-300',
  tight: 'border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300',
  constrained:
    'border-orange-500/35 bg-orange-500/12 text-orange-700 dark:text-orange-300',
  insufficient_memory:
    'border-rose-500/40 bg-rose-500/14 text-rose-700 dark:text-rose-300',
  unsupported:
    'border-zinc-500/35 bg-zinc-500/12 text-zinc-600 dark:text-zinc-300',
  unverified:
    'border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300',
};

export function StatusBadge({
  status,
  locale,
  compact = false,
  className,
}: {
  status: CompatibilityStatus;
  locale: Locale;
  compact?: boolean;
  className?: string;
}) {
  const t = TRANSLATIONS[locale].statuses[status];
  const Icon =
    status === 'comfortable'
      ? CheckCircle2
      : status === 'runnable'
        ? Sparkles
        : status === 'tight' || status === 'constrained'
          ? AlertTriangle
          : status === 'insufficient_memory'
            ? ShieldAlert
            : status === 'unverified'
              ? HelpCircle
              : Ban;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap',
        STATUS_STYLES[status],
        className,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span>{compact ? t.short : t.label}</span>
    </span>
  );
}

const CONFIDENCE_STYLES: Record<ConfidenceLevel, string> = {
  measured: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  interpolated: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  estimated: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
  unknown: 'border-zinc-500/30 bg-zinc-500/10 text-zinc-600 dark:text-zinc-400',
};

export function ConfidenceBadge({
  confidence,
  locale,
  className,
}: {
  confidence: ConfidenceLevel;
  locale: Locale;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium whitespace-nowrap',
        CONFIDENCE_STYLES[confidence],
        className,
      )}
    >
      <FlaskConical className="h-2.5 w-2.5 shrink-0" />
      {TRANSLATIONS[locale].confidences[confidence]}
    </span>
  );
}

export function CategoryBadge({
  category,
  locale,
}: {
  category: ModelCategory;
  locale: Locale;
}) {
  return (
    <span className="inline-flex items-center rounded border border-zinc-400/25 bg-zinc-500/10 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:text-zinc-300">
      {TRANSLATIONS[locale].categories[category]}
    </span>
  );
}
