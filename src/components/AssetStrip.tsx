'use client';

import { useState } from 'react';
import { CurrencyCode } from '@/lib/assets';
import { LiveAssetQuote } from '@/lib/coingecko';
import { formatFiat, formatPct } from '@/lib/math/format';

interface AssetStripProps {
  assets: LiveAssetQuote[];
  selectedSymbol: string;
  currency: CurrencyCode;
  fxRate: number;
  onSelect: (symbol: string) => void;
}

export function AssetSquircleLogo({
  asset,
  size = 26,
}: {
  asset: LiveAssetQuote;
  size?: number;
}) {
  const [broken, setBroken] = useState(false);

  if (asset.imageUrl && !broken) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={asset.imageUrl}
        alt={`${asset.name} logo`}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        style={{ width: size, height: size }}
        className="shrink-0 rounded-lg border border-white/20 bg-[#1B1F27] object-cover"
      />
    );
  }

  return (
    <span
      style={{ width: size, height: size, backgroundColor: asset.accentHex }}
      className="flex shrink-0 items-center justify-center rounded-lg text-[11px] font-bold text-white"
      aria-hidden="true"
    >
      {asset.name.slice(0, 2).toUpperCase()}
    </span>
  );
}

export default function AssetStrip({
  assets,
  selectedSymbol,
  currency,
  fxRate,
  onSelect,
}: AssetStripProps) {
  return (
    <section aria-label="Choose a company or gold">
      <div className="flex gap-2 overflow-x-auto pb-1.5 md:grid md:grid-cols-4 md:overflow-visible md:pb-0 xl:grid-cols-8">
        {assets.map((asset) => {
          const active = asset.symbol === selectedSymbol;
          const localPrice = asset.priceUsd * fxRate;
          const isPositive = asset.change24hPct >= 0;

          return (
            <button
              key={asset.symbol}
              type="button"
              onClick={() => onSelect(asset.symbol)}
              aria-pressed={active}
              className={`slice-press flex min-w-[144px] shrink-0 flex-col justify-between rounded-xl border px-3 py-2.5 text-left md:min-w-0 ${
                active
                  ? 'border-[#A3F000] bg-[#A3F000]/[0.08]'
                  : 'border-[#1E222B] bg-[#121418] hover:border-[#323846] hover:bg-[#161920]'
              }`}
            >
              <div className="flex items-center gap-2">
                <AssetSquircleLogo asset={asset} size={24} />
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-[#F5F6F7]">{asset.name}</div>
                  <div className="font-mono text-[10px] text-[#8E96A4]">{asset.symbol}</div>
                </div>
              </div>

              <div className="mt-2.5 flex items-baseline justify-between gap-1">
                <span className="font-mono text-xs font-semibold tabular-nums text-[#F5F6F7]">
                  {localPrice > 0 ? formatFiat(localPrice, currency) : '...'}
                </span>
                <span
                  className={`font-mono text-[10px] font-semibold tabular-nums ${
                    isPositive ? 'text-[#A3F000]' : 'text-[#FF635C]'
                  }`}
                >
                  {formatPct(asset.change24hPct)}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
