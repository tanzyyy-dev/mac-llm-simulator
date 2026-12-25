import { useMemo } from 'react';
import type { MacFamily, SocSpec } from '@/schemas';
import type { Currency, Locale } from '@/types';
import type { MacSelection } from '@/stores/useLabStore';
import { formatStorageLabel } from '@/engine';
import { formatPrice } from '@/utils/formatters';

interface Props {
  label: string;
  accentClass?: string;
  selection: MacSelection;
  onChange: (next: MacSelection) => void;
  macs: MacFamily[];
  socsById: Map<string, SocSpec>;
  locale: Locale;
  currency: Currency;
  testIdPrefix: string;
}

/**
 * Compact, strict Apple BTO hardware selector used across Simulate & Race modes.
 * Guarantees only real official MacFamily + SoC + Unified Memory + SSD combinations.
 */
export function MacQuickSelector({
  label,
  accentClass = 'text-sky-400',
  selection,
  onChange,
  macs,
  socsById,
  locale,
  currency,
  testIdPrefix,
}: Props) {
  const currentMacs = useMemo(
    () => macs.filter((m) => m.status === 'current' || m.id === selection.macFamilyId),
    [macs, selection.macFamilyId],
  );
  const macFamily =
    macs.find((m) => m.id === selection.macFamilyId) ?? currentMacs[0]!;
  const bto =
    macFamily.btoOptions.find((b) => b.socId === selection.socId) ??
    macFamily.btoOptions[0]!;
  const soc = socsById.get(bto.socId);

  const memUsd = bto.memoryUpgradeUsd[String(selection.memoryGiB)] ?? 0;
  const memJpy = bto.memoryUpgradeJpy[String(selection.memoryGiB)] ?? 0;
  const stoUsd = bto.storageUpgradeUsd[String(selection.storageGB)] ?? 0;
  const stoJpy = bto.storageUpgradeJpy[String(selection.storageGB)] ?? 0;
  const priceUsd = bto.basePriceUsd !== null ? bto.basePriceUsd + memUsd + stoUsd : null;
  const priceJpy = bto.basePriceJpy !== null ? bto.basePriceJpy + memJpy + stoJpy : null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`font-mono text-xs font-bold uppercase tracking-wider ${accentClass}`}>
          {label}
        </span>
        <span className="font-mono text-sm font-bold text-zinc-900 tabular-nums dark:text-white">
          {formatPrice(priceUsd, priceJpy, currency, locale)}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-12">
        <select
          aria-label={`${label} Mac Model`}
          data-testid={`${testIdPrefix}-family`}
          value={macFamily.id}
          onChange={(e) => {
            const nextMac = macs.find((m) => m.id === e.target.value);
            if (!nextMac) return;
            const firstBto = nextMac.btoOptions[0]!;
            onChange({
              macFamilyId: nextMac.id,
              socId: firstBto.socId,
              memoryGiB: firstBto.baseMemoryGiB,
              storageGB: firstBto.baseStorageGB,
            });
          }}
          className="lab-inset col-span-2 px-2.5 py-1.5 text-xs font-medium text-zinc-900 sm:col-span-5 dark:text-zinc-100"
        >
          {currentMacs.map((m) => (
            <option key={m.id} value={m.id}>
              {locale === 'ja' ? m.nameJa : m.name}
            </option>
          ))}
        </select>

        <select
          aria-label={`${label} SoC`}
          data-testid={`${testIdPrefix}-soc`}
          value={bto.socId}
          onChange={(e) => {
            const nextBto = macFamily.btoOptions.find((b) => b.socId === e.target.value);
            if (!nextBto) return;
            onChange({
              macFamilyId: macFamily.id,
              socId: nextBto.socId,
              memoryGiB: nextBto.allowedMemoryGiB.includes(selection.memoryGiB)
                ? selection.memoryGiB
                : nextBto.baseMemoryGiB,
              storageGB: nextBto.allowedStorageGB.includes(selection.storageGB)
                ? selection.storageGB
                : nextBto.baseStorageGB,
            });
          }}
          className="lab-inset col-span-1 px-2 py-1.5 font-mono text-xs text-zinc-900 sm:col-span-4 dark:text-zinc-100"
        >
          {macFamily.btoOptions.map((opt) => {
            const s = socsById.get(opt.socId);
            return (
              <option key={opt.socId} value={opt.socId}>
                {s?.shortName ?? opt.socId}
              </option>
            );
          })}
        </select>

        <div className="col-span-1 grid grid-cols-2 gap-1 sm:col-span-3">
          <select
            aria-label={`${label} RAM`}
            data-testid={`${testIdPrefix}-ram`}
            value={selection.memoryGiB}
            onChange={(e) =>
              onChange({
                ...selection,
                memoryGiB: Number(e.target.value),
              })
            }
            className="lab-inset px-1.5 py-1.5 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100"
          >
            {bto.allowedMemoryGiB.map((mem) => (
              <option key={mem} value={mem}>
                {mem}GB
              </option>
            ))}
          </select>

          <select
            aria-label={`${label} SSD`}
            data-testid={`${testIdPrefix}-ssd`}
            value={selection.storageGB}
            onChange={(e) =>
              onChange({
                ...selection,
                storageGB: Number(e.target.value),
              })
            }
            className="lab-inset px-1.5 py-1.5 font-mono text-xs text-zinc-900 dark:text-zinc-100"
          >
            {bto.allowedStorageGB.map((sto) => (
              <option key={sto} value={sto}>
                {formatStorageLabel(sto)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {soc && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">
          <span>
            {soc.generation === 'M6' && selection.memoryGiB <= 16 ? 153 : soc.memoryBandwidthGBs} GB/s
          </span>
          <span>·</span>
          <span>
            {macFamily.hasFan
              ? locale === 'ja'
                ? 'アクティブ冷却'
                : 'Active Cooling'
              : locale === 'ja'
                ? 'ファンレス静音'
                : 'Fanless Silent'}
          </span>
          <span>·</span>
          <span>{soc.gpuCores}c GPU</span>
        </div>
      )}
    </div>
  );
}
