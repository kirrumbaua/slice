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

function AssetLogo({ asset }: { asset: LiveAssetQuote }) {
  const [broken, setBroken] = useState(false);

  if (asset.imageUrl && !broken) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={asset.imageUrl}
        alt={`${asset.name} logo`}
        width={30}
        height={30}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className="h-[30px] w-[30px] shrink-0 rounded-full border border-[#ECE9E1] bg-white object-cover"
      />
    );
  }

  return (
    <span
      className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
      style={{ backgroundColor: asset.accentHex }}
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
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-[#141716]">Choose a company or gold</h2>
        <span className="text-xs text-[#5C635F]">Live Solana fractional prices</span>
      </div>

      <div className="flex gap-2.5 overflow-x-auto pb-1.5 sm:grid sm:grid-cols-4 sm:overflow-visible sm:pb-0">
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
              className={`slice-press flex min-w-[152px] shrink-0 flex-col justify-between rounded-2xl border p-3.5 text-left sm:min-w-0 ${
                active
                  ? 'border-[#0B6E4F] bg-[#ECF7F2]'
                  : 'border-[#E7E4DC] bg-white hover:border-[#C9C4B8]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <AssetLogo asset={asset} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[#141716]">{asset.name}</div>
                  <div className="font-mono text-[11px] text-[#5C635F]">{asset.symbol}</div>
                </div>
              </div>

              <div className="mt-3 flex items-baseline justify-between gap-1.5">
                <span className="font-mono text-sm font-semibold tabular-nums text-[#141716]">
                  {localPrice > 0 ? formatFiat(localPrice, currency) : '...'}
                </span>
                <span
                  className={`font-mono text-[11px] font-medium tabular-nums ${
                    isPositive ? 'text-[#0B6E4F]' : 'text-[#B02514]'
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
