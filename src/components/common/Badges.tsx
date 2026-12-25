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
    'bg-emerald-500/14 text-emerald-700 dark:bg-emerald-500/18 dark:text-emerald-300',
  runnable: 'bg-sky-500/14 text-sky-700 dark:bg-sky-500/18 dark:text-sky-300',
  tight: 'bg-amber-500/16 text-amber-800 dark:bg-amber-500/18 dark:text-amber-300',
  constrained:
    'bg-orange-500/16 text-orange-800 dark:bg-orange-500/18 dark:text-orange-300',
  insufficient_memory:
    'bg-rose-500/16 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
  unsupported:
    'bg-zinc-500/15 text-zinc-700 dark:bg-zinc-500/20 dark:text-zinc-300',
  unverified:
    'bg-violet-500/16 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
};

export function StatusBadge({
  status,
  locale,
  compact = false,
  size = 'sm',
  className,
}: {
  status: CompatibilityStatus;
  locale: Locale;
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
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
        'inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap',
        size === 'lg'
          ? 'px-3.5 py-1.5 text-sm font-semibold'
          : size === 'md'
            ? 'px-3 py-1 text-xs font-semibold'
            : 'px-2.5 py-0.5 text-xs',
        STATUS_STYLES[status],
        className,
      )}
    >
      <Icon className={cn('shrink-0', size === 'lg' ? 'h-4 w-4' : 'h-3.5 w-3.5')} />
      <span>{compact ? t.short : t.label}</span>
    </span>
  );
}

const CONFIDENCE_STYLES: Record<ConfidenceLevel, string> = {
  measured: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
  interpolated: 'bg-sky-500/12 text-sky-700 dark:text-sky-300',
  estimated: 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300',
  unknown: 'bg-zinc-500/15 text-zinc-600 dark:text-zinc-300',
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
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-xs font-medium whitespace-nowrap',
        CONFIDENCE_STYLES[confidence],
        className,
      )}
    >
      <FlaskConical className="h-3 w-3 shrink-0" />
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
    <span className="inline-flex items-center rounded-full bg-zinc-500/10 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:text-zinc-300">
      {TRANSLATIONS[locale].categories[category]}
    </span>
  );
}
