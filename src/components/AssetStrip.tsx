'use client';

import { useState } from 'react';
import { cn } from 'cn';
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
  size = 24,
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
        className="shrink-0 rounded-lg bg-secondary object-cover ring-1 ring-white/25"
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
              className={cn(
                'flex min-w-[144px] shrink-0 cursor-pointer flex-col justify-between rounded-xl border px-3 py-2.5 text-left transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 md:min-w-0',
                active
                  ? 'border-primary/80 bg-secondary text-foreground'
                  : 'border-border bg-card/75 text-foreground hover:border-input hover:bg-secondary/60'
              )}
            >
              <div className="flex items-center gap-2">
                <AssetSquircleLogo asset={asset} size={24} />
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-foreground">{asset.name}</div>
                  <div className="font-mono text-[10px] text-muted-foreground">{asset.symbol}</div>
                </div>
              </div>

              <div className="mt-2.5 flex items-baseline justify-between gap-1">
                <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                  {localPrice > 0 ? formatFiat(localPrice, currency) : '...'}
                </span>
                <span
                  className={cn(
                    'font-mono text-[10px] font-semibold tabular-nums',
                    isPositive ? 'text-primary' : 'text-destructive'
                  )}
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
