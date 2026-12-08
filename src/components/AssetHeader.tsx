'use client';

import { useState } from 'react';
import NumberFlow from '@number-flow/react';
import { cn } from 'cn';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  Clock,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { CURRENCIES, CurrencyCode } from '@/lib/assets';
import { LiveAssetQuote } from '@/lib/coingecko';
import { MarketHoursInfo } from '@/lib/math/fairPrice';
import { formatFiat, formatPct } from '@/lib/math/format';
import { TokenSafetyResult } from '@/lib/math/tokenSafety';
import { Badge } from '@/components/ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { AssetSquircleLogo } from './AssetStrip';

export interface IssuerMatchView {
  rwaId: string;
  pickedIssuer: string;
  pickedSymbol: string;
  pickedMint: string;
  eligibleCount: number;
  skippedCount: number;
  savedPerUnitVsNextLocal: number;
  savedPerUnitVsWorstLocal: number;
  savedOnOrderVsWorstLocal: number;
  comparisonNote: string | null;
  issuers: Array<{
    symbol: string;
    name: string;
    issuer: string;
    mint: string;
    priceLocal: number;
    effectivePriceLocal: number;
    reserveUsd: number;
    eligible: boolean;
    skippedReason: string | null;
    isBest: boolean;
  }>;
}

export interface SafetyApiResponse extends TokenSafetyResult {
  mint: string;
  reserveUsd: number;
  holdersCount: number | null;
  topPoolName: string | null;
}

interface AssetHeaderProps {
  asset: LiveAssetQuote;
  marketHours: MarketHoursInfo;
  currency: CurrencyCode;
  fxRate: number;
  issuerMatch: IssuerMatchView | null;
  safety: SafetyApiResponse | null;
  safetyLoading: boolean;
}

export default function AssetHeader({
  asset,
  marketHours,
  currency,
  fxRate,
  issuerMatch,
  safety,
  safetyLoading,
}: AssetHeaderProps) {
  const [issuersOpen, setIssuersOpen] = useState(false);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [marketHoursNoteOpen, setMarketHoursNoteOpen] = useState(false);

  const currencyCfg = CURRENCIES[currency];
  const sharePriceLocal = asset.priceUsd * fxRate;
  const fiatDecimals =
    sharePriceLocal > 0 && sharePriceLocal < 0.001
      ? 6
      : sharePriceLocal > 0 && sharePriceLocal < 1
      ? 4
      : currency === 'JPY'
      ? 0
      : 2;
  const isDayPositive = asset.change24hPct >= 0;
  const showMarketClock =
    asset.explorerGroup === 'stocks' || asset.category === 'Index ETF';

  const sessionTextClass = marketHours.isRegularHours
    ? 'text-primary'
    : marketHours.status === 'weekend'
    ? 'text-destructive'
    : 'text-amber-400';

  const hasMultiIssuerComparison = Boolean(issuerMatch && issuerMatch.issuers.length >= 2);
  const showSafetyStrip = !hasMultiIssuerComparison && (safety || safetyLoading);

  return (
    <section aria-label="Selected asset price and protection" className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <AssetSquircleLogo asset={asset} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-foreground sm:text-3xl sm:leading-tight">
              {asset.name}
            </h1>
            <Badge
              variant="secondary"
              className="rounded-md border border-border font-mono text-xs font-semibold text-muted-foreground"
            >
              {issuerMatch?.pickedSymbol || asset.symbol}
            </Badge>
            <span className="text-xs text-muted-foreground">{asset.category}</span>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>{asset.shortDesc}</span>
            {showMarketClock ? (
              <button
                type="button"
                onClick={() => setMarketHoursNoteOpen((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                <Clock className={cn('size-3.5 shrink-0', sessionTextClass)} />
                <span>{marketHours.isRegularHours ? 'US market open' : 'US market closed'}</span>
                <span className="font-mono tabular-nums opacity-85">
                  ({marketHours.nextChangeText})
                </span>
              </button>
            ) : null}
          </div>

          {marketHoursNoteOpen && showMarketClock ? (
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              Wall Street trades 9:30 AM to 4:00 PM ET. Solana tokenized shares trade 24/7, and
              Slice compares every quote live against CoinGecko reference prices.
            </p>
          ) : null}
        </div>
      </div>

      {/* Hero Live Price */}
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <div className="font-mono text-4xl font-bold tracking-[-0.03em] tabular-nums text-foreground sm:text-[44px] sm:leading-none">
          {sharePriceLocal > 0 ? (
            <NumberFlow
              value={sharePriceLocal}
              prefix={currencyCfg.symbol}
              locales="en-US"
              format={{
                minimumFractionDigits: fiatDecimals,
                maximumFractionDigits: fiatDecimals,
              }}
            />
          ) : (
            '...'
          )}
        </div>
        <span
          className={cn(
            'font-mono text-sm font-semibold tabular-nums',
            isDayPositive ? 'text-primary' : 'text-destructive'
          )}
        >
          {formatPct(asset.change24hPct)} today
        </span>
        {currency !== 'USD' && asset.priceUsd > 0 ? (
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {formatFiat(asset.priceUsd, 'USD')} per {asset.unitLabel}
          </span>
        ) : null}
      </div>

      {/* Multi-Issuer Best-Price Match Strip (CoinGecko /rwas/{id} + Onchain Multi-Token) */}
      {hasMultiIssuerComparison && issuerMatch ? (
        <Collapsible open={issuersOpen} onOpenChange={setIssuersOpen}>
          <div className="rounded-xl border border-primary/25 bg-card px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2 text-xs">
                <BadgeCheck className="size-4 shrink-0 text-primary" />
                <span className="font-semibold text-foreground">
                  Best match: {issuerMatch.pickedIssuer} ({issuerMatch.pickedSymbol})
                </span>
                {issuerMatch.savedPerUnitVsNextLocal >= 0.05 ? (
                  <span className="whitespace-nowrap rounded-md bg-primary/12 px-2 py-0.5 font-mono text-xs font-semibold tabular-nums text-primary">
                    Saves {formatFiat(issuerMatch.savedPerUnitVsNextLocal, currency)}/{asset.unitLabel}
                  </span>
                ) : null}
              </div>

              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
                >
                  <span>Compare {issuerMatch.issuers.length} Solana issuers</span>
                  <ChevronDown
                    className={cn(
                      'size-3.5 transition-transform duration-200',
                      issuersOpen && 'rotate-180'
                    )}
                  />
                </button>
              </CollapsibleTrigger>
            </div>

            {issuerMatch.comparisonNote ? (
              <p className="mt-1.5 text-xs text-muted-foreground">{issuerMatch.comparisonNote}</p>
            ) : null}

            <CollapsibleContent className="mt-3 border-t border-border pt-3">
              <div className="flex flex-col divide-y divide-border">
                {issuerMatch.issuers.map((item) => (
                  <div
                    key={`${item.mint}-${item.issuer}`}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-foreground">{item.issuer}</span>
                      <span className="font-mono text-muted-foreground">{item.symbol}</span>
                      {item.isBest ? (
                        <span className="rounded bg-primary/15 px-1.5 py-0.5 text-xs font-semibold text-primary">
                          Auto-selected
                        </span>
                      ) : !item.eligible ? (
                        <span className="rounded bg-destructive/12 px-1.5 py-0.5 text-xs font-medium text-destructive">
                          Skipped
                        </span>
                      ) : null}
                    </div>

                    <div className="text-right font-mono tabular-nums">
                      {item.eligible ? (
                        <div className="flex items-center gap-3">
                          <span className="text-muted-foreground">
                            {item.reserveUsd >= 1_000_000
                              ? `$${(item.reserveUsd / 1_000_000).toFixed(1)}M pool`
                              : `$${Math.round(item.reserveUsd / 1_000)}K pool`}
                          </span>
                          <span className="font-semibold text-foreground">
                            {formatFiat(item.effectivePriceLocal, currency)}
                          </span>
                        </div>
                      ) : (
                        <span className="font-sans text-xs text-muted-foreground">
                          {item.skippedReason}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CollapsibleContent>
          </div>
        </Collapsible>
      ) : null}

      {/* Plain-English Safety & Liquidity Check Strip for Crypto / Searched Solana Coins */}
      {showSafetyStrip ? (
        <Collapsible open={safetyOpen} onOpenChange={setSafetyOpen}>
          <div
            className={cn(
              'rounded-xl border px-4 py-3',
              safety?.level === 'risky'
                ? 'border-destructive/35 bg-destructive/[0.06]'
                : safety?.level === 'caution'
                ? 'border-amber-500/35 bg-amber-500/[0.06]'
                : 'border-border bg-card'
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                {safety?.level === 'risky' ? (
                  <ShieldAlert className="size-4 shrink-0 text-destructive" />
                ) : safety?.level === 'caution' ? (
                  <AlertTriangle className="size-4 shrink-0 text-amber-400" />
                ) : (
                  <ShieldCheck className="size-4 shrink-0 text-primary" />
                )}
                <span className="font-semibold text-foreground">
                  {safetyLoading && !safety
                    ? 'Checking Solana liquidity and safety...'
                    : safety?.headline || 'Live safety check'}
                </span>
              </div>

              {safety ? (
                <CollapsibleTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-foreground"
                  >
                    <span>See 4 checks</span>
                    <ChevronDown
                      className={cn(
                        'size-3.5 transition-transform duration-200',
                        safetyOpen && 'rotate-180'
                      )}
                    />
                  </button>
                </CollapsibleTrigger>
              ) : null}
            </div>

            {safety?.summary ? (
              <p className="mt-1 text-xs text-muted-foreground">{safety.summary}</p>
            ) : null}

            {safety ? (
              <CollapsibleContent className="mt-3 border-t border-border pt-3">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {safety.checks.map((chk) => (
                    <div key={chk.id} className="flex items-start gap-2 text-xs">
                      {chk.status === 'good' ? (
                        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-primary" />
                      ) : chk.status === 'warn' ? (
                        <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-400" />
                      ) : (
                        <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-destructive" />
                      )}
                      <div>
                        <div className="font-semibold text-foreground">{chk.label}</div>
                        <div className="text-muted-foreground">{chk.detail}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </CollapsibleContent>
            ) : null}
          </div>
        </Collapsible>
      ) : null}
    </section>
  );
}
