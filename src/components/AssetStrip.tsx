'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from 'cn';
import { Loader2, Search, X } from 'lucide-react';
import { CurrencyCode, EXPLORER_GROUPS, ExplorerGroupId } from '@/lib/assets';
import { LiveAssetQuote, SearchTokenItem } from '@/lib/coingecko';
import { formatFiat, formatPct } from '@/lib/math/format';
import { Input } from '@/components/ui/input';

interface AssetStripProps {
  assets: LiveAssetQuote[];
  selectedAsset: LiveAssetQuote;
  activeGroup: ExplorerGroupId;
  onGroupChange: (group: ExplorerGroupId) => void;
  currency: CurrencyCode;
  fxRate: number;
  onSelectCurated: (symbol: string) => void;
  onSelectSearchedToken: (item: SearchTokenItem) => void;
}

export function AssetSquircleLogo({
  asset,
  size = 28,
}: {
  asset: { name: string; imageUrl: string | null; accentHex: string };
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
        className="shrink-0 rounded-lg bg-secondary object-cover ring-1 ring-white/20"
      />
    );
  }

  return (
    <span
      style={{ width: size, height: size, backgroundColor: asset.accentHex }}
      className="flex shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white"
      aria-hidden="true"
    >
      {asset.name.slice(0, 2).toUpperCase()}
    </span>
  );
}

export default function AssetStrip({
  assets,
  selectedAsset,
  activeGroup,
  onGroupChange,
  currency,
  fxRate,
  onSelectCurated,
  onSelectSearchedToken,
}: AssetStripProps) {
  const [query, setQuery] = useState('');
  const [searchState, setSearchState] = useState<{
    query: string;
    results: SearchTokenItem[];
    error: string | null;
  }>({ query: '', results: [], error: null });
  const [searchOpen, setSearchOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const trimmedQuery = query.trim();
  const visibleGroupAssets = assets
    .filter((a) => a.explorerGroup === activeGroup && a.featuredInGroup)
    .slice(0, 4);

  const results =
    trimmedQuery.length >= 2 && searchState.query === trimmedQuery
      ? searchState.results
      : [];
  const searchError =
    trimmedQuery.length >= 2 && searchState.query === trimmedQuery
      ? searchState.error
      : null;
  const searching =
    trimmedQuery.length >= 2 && searchState.query !== trimmedQuery;

  useEffect(() => {
    if (trimmedQuery.length < 2) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmedQuery)}`, {
          signal: controller.signal,
        });
        const data = (await res.json()) as { results?: SearchTokenItem[]; error?: string };
        if (!res.ok) throw new Error(data.error || 'Search unavailable right now.');
        setSearchState({
          query: trimmedQuery,
          results: Array.isArray(data.results) ? data.results : [],
          error: null,
        });
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setSearchState({
          query: trimmedQuery,
          results: [],
          error: err instanceof Error ? err.message : 'Unable to search right now.',
        });
      }
    }, 260);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmedQuery]);

  useEffect(() => {
    if (!searchOpen) return;
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setSearchOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [searchOpen]);

  function handlePickResult(item: SearchTokenItem) {
    setSearchOpen(false);
    setQuery('');
    setSearchState({ query: '', results: [], error: null });
    if (item.isCurated) {
      onSelectCurated(item.symbol);
    } else {
      onSelectSearchedToken(item);
    }
  }

  return (
    <section aria-label="Find a stock, treasury, gold, or Solana coin" className="flex flex-col gap-3">
      {/* Row 1: Category Filter Pills (4 choices) + Universal CoinGecko Search */}
      <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
        <div
          role="tablist"
          aria-label="Asset categories"
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5 md:pb-0"
        >
          {EXPLORER_GROUPS.map((group) => {
            const active = activeGroup === group.id && !selectedAsset.isCustomSearch;
            return (
              <button
                key={group.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onGroupChange(group.id)}
                className={cn(
                  'shrink-0 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                  active
                    ? 'border-primary/70 bg-primary/12 text-primary'
                    : 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground'
                )}
              >
                {group.label}
              </button>
            );
          })}
        </div>

        <div ref={containerRef} className="relative w-full md:w-[340px]">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="slice-asset-search"
            type="text"
            value={query}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchOpen(true);
            }}
            placeholder="Search stocks, gold, treasuries, or coins"
            aria-label="Search stocks, gold, treasuries, or coins"
            className="h-10 rounded-xl border-border bg-card pr-9 pl-9 text-base text-foreground placeholder:text-muted-foreground md:text-sm"
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setQuery('');
                setSearchState({ query: '', results: [], error: null });
                setSearchOpen(false);
              }}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-1 text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          ) : null}

          {searchOpen && query.trim().length >= 2 ? (
            <div className="absolute right-0 left-0 z-40 mt-1.5 overflow-hidden rounded-xl border border-border bg-popover shadow-xl">
              {searching ? (
                <div className="flex items-center gap-2 px-4 py-3 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" />
                  Searching live Solana markets via CoinGecko...
                </div>
              ) : searchError ? (
                <div className="px-4 py-3 text-xs text-destructive">{searchError}</div>
              ) : results.length === 0 ? (
                <div className="px-4 py-3 text-xs text-muted-foreground">
                  No active Solana market found for &ldquo;{query.trim()}&rdquo;. Try a name like
                  Google, Bonk, or paste a Solana token address.
                </div>
              ) : (
                <ul className="max-h-72 divide-y divide-border overflow-y-auto">
                  {results.map((item) => (
                    <li key={item.mint}>
                      <button
                        type="button"
                        onClick={() => handlePickResult(item)}
                        className="flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-secondary/70"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <AssetSquircleLogo
                            asset={{
                              name: item.name,
                              imageUrl: item.imageUrl,
                              accentHex: item.isCurated ? '#1E6091' : '#334155',
                            }}
                            size={28}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-foreground">
                              {item.name}
                            </div>
                            <div className="flex items-center gap-2 text-xs text-muted-foreground">
                              <span className="font-mono">{item.symbol}</span>
                              <span>{item.category}</span>
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 text-right font-mono text-xs tabular-nums">
                          <div className="font-semibold text-foreground">
                            {item.priceUsd > 0
                              ? formatFiat(item.priceUsd * fxRate, currency)
                              : 'Live'}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {item.reserveUsd >= 1_000_000
                              ? `$${(item.reserveUsd / 1_000_000).toFixed(1)}M depth`
                              : item.reserveUsd >= 1_000
                              ? `$${Math.round(item.reserveUsd / 1_000)}K depth`
                              : 'Thin pool'}
                          </div>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {/* Row 2: At most 4 clean, legible quick-picks (>= 12px font size, zero 10px micro-text) */}
      <div
        className={cn(
          'grid gap-2.5',
          visibleGroupAssets.length <= 2
            ? 'grid-cols-1 sm:grid-cols-2'
            : 'grid-cols-2 lg:grid-cols-4'
        )}
      >
        {visibleGroupAssets.map((asset) => {
          const active = asset.mint === selectedAsset.mint;
          const localPrice = asset.priceUsd * fxRate;
          const isPositive = asset.change24hPct >= 0;

          return (
            <button
              key={asset.symbol}
              type="button"
              onClick={() => onSelectCurated(asset.symbol)}
              aria-pressed={active}
              className={cn(
                'flex cursor-pointer flex-col justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition-colors outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 sm:flex-row sm:items-center sm:px-3.5',
                active
                  ? 'border-primary/80 bg-secondary text-foreground'
                  : 'border-border bg-card/80 text-foreground hover:border-input hover:bg-secondary/50'
              )}
            >
              <div className="flex min-w-0 items-center gap-2">
                <AssetSquircleLogo asset={asset} size={26} />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-foreground">{asset.name}</div>
                  <div className="truncate text-xs text-muted-foreground">{asset.category}</div>
                </div>
              </div>

              <div className="flex shrink-0 items-baseline justify-between gap-2 font-mono tabular-nums sm:flex-col sm:items-end sm:gap-0">
                <div className="text-xs font-semibold text-foreground">
                  {localPrice > 0 ? formatFiat(localPrice, currency) : '...'}
                </div>
                <div
                  className={cn(
                    'text-xs font-semibold',
                    isPositive ? 'text-primary' : 'text-destructive'
                  )}
                >
                  {formatPct(asset.change24hPct)}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
