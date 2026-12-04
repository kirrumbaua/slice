'use client';

import { useEffect, useMemo, useState } from 'react';
import NumberFlow from '@number-flow/react';
import { cn } from 'cn';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { CURRENCIES, CurrencyCode } from '@/lib/assets';
import { AssetDexPool, LiveAssetQuote } from '@/lib/coingecko';
import { FairPriceVerdict, MarketHoursInfo } from '@/lib/math/fairPrice';
import { formatFiat, formatPct, formatShares } from '@/lib/math/format';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export interface QuoteApiResponse {
  symbol: string;
  name: string;
  mint: string;
  currency: CurrencyCode;
  fxRate: number;
  payWith: 'USDC' | 'SOL';
  inputHuman: number;
  amountLocal: number;
  amountUsd: number;
  sharesOut: number;
  referenceUsd: number;
  referenceLocal: number;
  effectiveExecutionUsd: number;
  effectiveExecutionLocal: number;
  quoteSource: 'jupiter_live' | 'pool_model';
  jupiterPriceImpactPct: number;
  jupiterRouteLabels: string[];
  estimatedNetworkFeeUsd: number;
  estimatedNetworkFeeLocal: number;
  marketHours: MarketHoursInfo;
  verdict: FairPriceVerdict & {
    extraCostLocal: number;
    savedVsBankWireLocal: number;
    savedVsWorstPoolLocal: number;
    recommendedSafeSplitLocal: number | null;
  };
  proof: {
    poolsCompared: number;
    bestPool: AssetDexPool | null;
    worstPool: AssetDexPool | null;
    topPools: AssetDexPool[];
  };
  updatedAt: number;
}

interface SwapPreviewResponse {
  quoted: boolean;
  txBuilt: boolean;
  simulatedFor: string;
  isDemoWallet?: boolean;
  symbol: string;
  name: string;
  currency: CurrencyCode;
  payWith: 'USDC' | 'SOL';
  sharesOut: number;
  effectiveExecutionUsd: number;
  priceImpactPct: number;
  routeLabels: string[];
  txBytes?: number;
  computeUnitLimit?: number | null;
  prioritizationFeeLamports?: number;
  networkFeeLocal?: number;
  lastValidBlockHeight?: number | null;
  simulationSlot?: number | null;
  transactionVersion?: string | number;
  simulationError?: unknown;
  note?: string;
  error?: string;
}

interface FairPriceCardProps {
  asset: LiveAssetQuote;
  currency: CurrencyCode;
  amountText: string;
  onAmountTextChange: (next: string) => void;
  payWith: 'USDC' | 'SOL';
  onPayWithChange: (next: 'USDC' | 'SOL') => void;
  quote: QuoteApiResponse | null;
  quoteLoading: boolean;
  quoteError: string | null;
  walletAddress: string | null;
}

export default function FairPriceCard({
  asset,
  currency,
  amountText,
  onAmountTextChange,
  payWith,
  onPayWithChange,
  quote,
  quoteLoading,
  quoteError,
  walletAddress,
}: FairPriceCardProps) {
  const [proofOpen, setProofOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewState, setPreviewState] = useState<{
    key: string;
    data: SwapPreviewResponse | null;
    error: string | null;
  } | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<'blink' | 'receipt' | null>(null);

  const currencyCfg = CURRENCIES[currency];
  const numericAmount = Number(amountText.replace(/,/g, ''));
  const currentPreviewKey = `${asset.symbol}:${currency}:${payWith}:${amountText}`;
  const previewData =
    previewState && previewState.key === currentPreviewKey ? previewState.data : null;
  const previewError =
    previewState && previewState.key === currentPreviewKey ? previewState.error : null;

  const matchedPreset = useMemo(() => {
    const match = currencyCfg.presets.find((p) => Math.abs(numericAmount - p) < 0.001);
    return match ? String(match) : '';
  }, [currencyCfg.presets, numericAmount]);

  const quoteAmountUsd = quote?.amountUsd;
  const blinkUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://slice.vercel.app';
    const usd = quoteAmountUsd && quoteAmountUsd > 0 ? quoteAmountUsd : 25;
    return `${origin}/api/actions/buy/${asset.symbol}?amountUsd=${usd.toFixed(2)}`;
  }, [asset.symbol, quoteAmountUsd]);

  const solanaPayUri = useMemo(() => `solana:${blinkUrl}`, [blinkUrl]);

  useEffect(() => {
    if (!shareOpen) return;
    let cancelled = false;
    QRCode.toDataURL(solanaPayUri, {
      width: 224,
      margin: 1,
      color: {
        dark: '#090A0C',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [shareOpen, solanaPayUri]);

  async function handlePreviewSwap() {
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) return;
    const reqKey = currentPreviewKey;
    setPreviewLoading(true);
    setPreviewState({ key: reqKey, data: null, error: null });
    try {
      const res = await fetch('/api/solana/swap-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: asset.symbol,
          amountLocal: numericAmount,
          currency,
          payWith,
          userPublicKey: walletAddress || undefined,
        }),
      });
      const data = (await res.json()) as SwapPreviewResponse;
      if (!res.ok) {
        throw new Error(data.error || 'Swap preview unavailable right now.');
      }
      setPreviewState({ key: reqKey, data, error: null });
    } catch (err) {
      setPreviewState({
        key: reqKey,
        data: null,
        error: err instanceof Error ? err.message : 'Unable to simulate route right now.',
      });
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleCopy(text: string, key: 'blink' | 'receipt') {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS context
    }
  }

  const verdict = quote?.verdict;
  const shareDigits = quote && quote.sharesOut > 0 && quote.sharesOut < 0.01 ? 6 : 4;

  const receiptText = quote
    ? `Slice Fair Price Check: ${formatFiat(quote.amountLocal, currency)} -> ${formatShares(
        quote.sharesOut
      )} ${asset.name} (${asset.symbol}) on Solana via ${
        quote.jupiterRouteLabels.join(' + ') || 'Jupiter'
      }. Spread vs CoinGecko: ${formatPct(quote.verdict.spreadPct)}. Blink: ${blinkUrl}`
    : '';

  const shieldBadge = useMemo(() => {
    if (!verdict || !quote) return null;
    const spreadText = `${verdict.spreadPct >= 0 ? '+' : ''}${verdict.spreadPct.toFixed(2)}%`;

    if (verdict.status === 'overpriced') {
      return {
        variant: 'destructive' as const,
        className: 'font-mono text-[11px] font-semibold tabular-nums',
        dotClass: 'bg-destructive',
        label: `High markup · ${spreadText}`,
      };
    }

    if (verdict.status === 'fair') {
      return {
        variant: 'secondary' as const,
        className:
          'border border-primary/30 bg-primary/10 font-mono text-[11px] font-semibold tabular-nums text-primary',
        dotClass: 'bg-primary',
        label: `Fair price · ${spreadText}`,
      };
    }

    if (!quote.marketHours.isRegularHours && verdict.spreadPct <= 0.6) {
      return {
        variant: 'secondary' as const,
        className:
          'border border-border bg-secondary font-mono text-[11px] font-semibold tabular-nums text-foreground',
        dotClass: 'bg-primary',
        label: `Tight · ${spreadText}`,
      };
    }

    return {
      variant: 'secondary' as const,
      className:
        'border border-amber-500/30 bg-amber-500/10 font-mono text-[11px] font-semibold tabular-nums text-amber-300',
      dotClass: 'bg-amber-400',
      label: `Elevated · ${spreadText}`,
    };
  }, [verdict, quote]);

  const routeSummary = quote
    ? `${quote.jupiterRouteLabels[0] || 'Jupiter'} · ${quote.proof.poolsCompared} pools`
    : 'Jupiter routing';

  return (
    <Card
      aria-label="Fair price order ticket"
      className="gap-4 border border-border bg-card py-5 ring-0 lg:sticky lg:top-[76px] [--card-spacing:--spacing(5)]"
    >
      <CardHeader className="items-center">
        <CardTitle className="text-[15px] font-bold tracking-[-0.02em] text-foreground sm:text-base">
          Buy a slice of {asset.name}
        </CardTitle>
        <CardDescription className="text-xs">Live Solana quote vs. CoinGecko</CardDescription>
        <CardAction>
          <Tabs value={payWith} onValueChange={(v) => onPayWithChange(v as 'USDC' | 'SOL')}>
            <TabsList className="h-8 border border-border bg-background p-0.5">
              <TabsTrigger
                value="USDC"
                className="px-2.5 text-xs font-semibold data-active:border-transparent data-active:bg-secondary data-active:text-foreground dark:data-active:bg-secondary"
              >
                USDC
              </TabsTrigger>
              <TabsTrigger
                value="SOL"
                className="px-2.5 text-xs font-semibold data-active:border-transparent data-active:bg-secondary data-active:text-foreground dark:data-active:bg-secondary"
              >
                SOL
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {/* Local Currency Spend Input */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <label htmlFor="slice-amount-input" className="font-medium">
              You spend ({currencyCfg.name})
            </label>
            <span className="font-mono tabular-nums">
              {quote ? `≈ ${formatFiat(quote.amountUsd, 'USD')}` : ''}
            </span>
          </div>

          <div className="flex items-center rounded-xl border border-input bg-background px-3.5 py-2.5 transition-colors focus-within:border-primary/80 focus-within:ring-2 focus-within:ring-primary/15">
            <span className="font-mono text-2xl font-medium text-muted-foreground select-none sm:text-3xl">
              {currencyCfg.symbol}
            </span>
            <Input
              id="slice-amount-input"
              type="text"
              inputMode="decimal"
              value={amountText}
              onChange={(e) => {
                const cleaned = e.target.value.replace(/[^0-9.]/g, '');
                onAmountTextChange(cleaned);
              }}
              placeholder={String(currencyCfg.defaultAmount)}
              className="h-auto border-0 bg-transparent px-2 py-0 font-mono text-3xl font-semibold tracking-[-0.02em] tabular-nums text-foreground shadow-none focus-visible:border-transparent focus-visible:ring-0 md:text-3xl dark:bg-transparent"
            />
            <span className="font-mono text-xs font-semibold text-muted-foreground select-none">
              {currency}
            </span>
          </div>

          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            spacing={2}
            value={matchedPreset}
            onValueChange={(val) => {
              if (val) onAmountTextChange(val);
            }}
            aria-label="Quick spend presets"
            className="grid w-full grid-cols-3"
          >
            {currencyCfg.presets.map((preset) => (
              <ToggleGroupItem
                key={preset}
                value={String(preset)}
                className="h-8 border-border bg-background/70 font-mono text-xs font-medium tabular-nums text-muted-foreground hover:bg-secondary hover:text-foreground data-[state=on]:border-primary/70 data-[state=on]:bg-primary/12 data-[state=on]:text-primary"
              >
                {formatFiat(preset, currency, { decimals: 0 })}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        {/* Estimated Shares Output */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/70 px-3.5 py-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              Estimated shares received
            </span>
            <div className="flex items-baseline gap-1.5">
              {quoteLoading && !quote ? (
                <Skeleton className="mt-0.5 h-7 w-36" />
              ) : quote ? (
                <>
                  <span className="font-mono text-2xl font-bold tracking-[-0.02em] tabular-nums text-foreground">
                    <NumberFlow
                      value={quote.sharesOut}
                      locales="en-US"
                      format={{
                        minimumFractionDigits: shareDigits,
                        maximumFractionDigits: shareDigits,
                      }}
                    />
                  </span>
                  <span className="font-mono text-xs font-semibold text-muted-foreground">
                    {asset.symbol}
                  </span>
                </>
              ) : (
                <span className="text-xs text-muted-foreground">Enter an amount to quote</span>
              )}
            </div>
          </div>

          {quote ? (
            <div className="flex flex-col items-end gap-0.5 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
              <span className="font-medium text-foreground">
                {quote.payWith === 'SOL'
                  ? `${quote.inputHuman.toLocaleString('en-US', {
                      minimumFractionDigits: 4,
                      maximumFractionDigits: 4,
                    })} SOL`
                  : `${quote.inputHuman.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })} USDC`}
              </span>
              <span>1 {asset.symbol} ≈ {formatFiat(quote.effectiveExecutionLocal, currency)}</span>
            </div>
          ) : null}
        </div>

        <Separator />

        {/* Clean OKX / Wise Quote Breakdown Ledger */}
        {quoteError ? (
          <Alert variant="destructive" className="border-destructive/30 bg-destructive/[0.07]">
            <AlertTriangle className="size-4" />
            <AlertTitle className="text-xs font-semibold">Quote unavailable</AlertTitle>
            <AlertDescription className="text-xs">{quoteError}</AlertDescription>
          </Alert>
        ) : quote && verdict ? (
          <div className="flex flex-col gap-3">
            {/* High-impact destructive alert ONLY when spread > 2% */}
            {verdict.status === 'overpriced' ? (
              <Alert variant="destructive" className="border-destructive/35 bg-destructive/[0.08]">
                <AlertTriangle className="size-4" />
                <AlertTitle className="text-xs font-semibold">
                  High price impact ({formatPct(verdict.spreadPct)})
                </AlertTitle>
                <AlertDescription className="text-xs leading-relaxed">
                  Solana liquidity is thin for this size. Estimated markup loss:{' '}
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    {formatFiat(verdict.extraCostLocal, currency)}
                  </span>
                  .
                  {verdict.recommendedSafeSplitLocal ? (
                    <div className="mt-2.5">
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() =>
                          onAmountTextChange(String(Math.round(verdict.recommendedSafeSplitLocal!)))
                        }
                        className="h-7 bg-destructive px-3 text-xs font-semibold text-destructive-foreground hover:bg-destructive/90 dark:bg-destructive dark:hover:bg-destructive/90"
                      >
                        Use safer split ({formatFiat(verdict.recommendedSafeSplitLocal, currency)})
                        <ArrowRight className="size-3.5" />
                      </Button>
                    </div>
                  ) : null}
                </AlertDescription>
              </Alert>
            ) : null}

            {/* Hairline-Aligned Key-Value Ledger Rows */}
            <div className="flex flex-col gap-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="inline-flex cursor-default items-center gap-1.5 text-muted-foreground hover:text-foreground">
                      <span>Fair Price Shield</span>
                      <Info className="size-3.5" />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="left" className="max-w-[260px]">
                    Compares your live Jupiter Solana fill price against CoinGecko&apos;s global
                    reference price. Current NYSE status: {quote.marketHours.label} (
                    {quote.marketHours.nextChangeText}).
                  </TooltipContent>
                </Tooltip>

                {shieldBadge ? (
                  <Badge variant={shieldBadge.variant} className={shieldBadge.className}>
                    <span className={cn('size-1.5 rounded-full', shieldBadge.dotClass)} />
                    {shieldBadge.label}
                  </Badge>
                ) : null}
              </div>

              {verdict.extraCostLocal > 0.01 && verdict.status !== 'overpriced' ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Estimated spread cost</span>
                  <span className="font-mono font-medium tabular-nums text-foreground">
                    {formatFiat(verdict.extraCostLocal, currency)}
                  </span>
                </div>
              ) : null}

              {verdict.savedVsWorstPoolLocal >= 1 ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">
                    vs. thinnest pool (+{verdict.thinPoolTrapPct.toFixed(1)}%)
                  </span>
                  <span className="font-mono font-medium tabular-nums text-primary">
                    Saves {formatFiat(verdict.savedVsWorstPoolLocal, currency)}
                  </span>
                </div>
              ) : null}

              {verdict.savedVsBankWireLocal > 1 ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">vs. $25 bank wire</span>
                  <span className="font-mono font-medium tabular-nums text-foreground">
                    Saves ~{formatFiat(verdict.savedVsBankWireLocal, currency)}
                  </span>
                </div>
              ) : null}

              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Solana network fee</span>
                <span className="font-mono tabular-nums text-foreground">
                  ~{formatFiat(quote.estimatedNetworkFeeLocal, currency)}
                </span>
              </div>
            </div>

            {/* Official shadcn Collapsible Route Verification */}
            <Collapsible open={proofOpen} onOpenChange={setProofOpen}>
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="flex w-full cursor-pointer items-center justify-between rounded-lg px-1 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <span className="font-medium">Route &amp; pool verification</span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                    <span>{routeSummary}</span>
                    <ChevronDown
                      className={cn(
                        'size-3.5 transition-transform duration-200',
                        proofOpen && 'rotate-180'
                      )}
                    />
                  </span>
                </button>
              </CollapsibleTrigger>

              <CollapsibleContent className="pt-2">
                <div className="flex flex-col gap-2 rounded-xl border border-border bg-background/70 p-3 text-xs">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-foreground">CoinGecko reference</span>
                    <span className="font-mono font-medium tabular-nums text-foreground">
                      {formatFiat(quote.referenceUsd, 'USD')}
                      {currency !== 'USD' ? ` (${formatFiat(quote.referenceLocal, currency)})` : ''}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-foreground">Best Solana route</span>
                    <span className="text-right font-mono font-medium tabular-nums text-foreground">
                      {formatFiat(quote.effectiveExecutionUsd, 'USD')} via{' '}
                      {quote.jupiterRouteLabels.join(' + ') || 'Jupiter'}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-foreground">Solana pools scanned</span>
                    <span className="font-mono font-medium tabular-nums text-foreground">
                      {quote.proof.poolsCompared} pools
                      {quote.proof.bestPool
                        ? ` ($${Math.round(quote.proof.bestPool.reserveUsd).toLocaleString(
                            'en-US'
                          )} top depth)`
                        : ''}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-foreground">NYSE session</span>
                    <span className="font-mono font-medium tabular-nums text-foreground">
                      {quote.marketHours.label} · {quote.marketHours.nextChangeText}
                    </span>
                  </div>
                </div>
              </CollapsibleContent>
            </Collapsible>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        )}

        {/* Primary CTA + Official shadcn Share / QR Dialog */}
        <div className="flex flex-col gap-2 pt-1 sm:flex-row">
          <Button
            type="button"
            size="lg"
            onClick={handlePreviewSwap}
            disabled={
              previewLoading || !quote || !Number.isFinite(numericAmount) || numericAmount <= 0
            }
            className="h-11 w-full rounded-xl text-sm font-bold sm:w-auto sm:flex-1"
          >
            {previewLoading ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                Simulating on mainnet...
              </>
            ) : (
              <>
                Preview Solana Swap
                <ArrowRight className="size-4" />
              </>
            )}
          </Button>

          <Dialog open={shareOpen} onOpenChange={setShareOpen}>
            <DialogTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={!quote}
                className="h-11 rounded-xl border-border bg-secondary/70 px-4 text-sm font-semibold hover:bg-secondary"
              >
                <QrCode className="size-4" />
                Share / QR
              </Button>
            </DialogTrigger>

            <DialogContent className="border-border bg-card sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="text-base font-bold tracking-[-0.02em]">
                  Share {asset.name} on Solana
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Scan with Phantom or Solflare mobile, or share this Solana Blink link anywhere.
                </DialogDescription>
              </DialogHeader>

              <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-background p-5">
                {qrDataUrl ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={qrDataUrl}
                    alt={`Solana Pay QR code to buy ${asset.name}`}
                    width={196}
                    height={196}
                    className="size-[196px] rounded-xl bg-white p-2.5"
                  />
                ) : (
                  <Skeleton className="size-[196px] rounded-xl" />
                )}
                <div className="text-center text-xs text-muted-foreground">
                  <span className="font-mono font-semibold text-foreground">
                    {quote ? formatFiat(quote.amountLocal, currency) : ''}
                  </span>{' '}
                  into {asset.name} ({asset.symbol}) via Jupiter
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">Solana Blink URL</span>
                <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2">
                  <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-foreground">
                    {blinkUrl}
                  </code>
                  <Button
                    type="button"
                    size="xs"
                    onClick={() => handleCopy(blinkUrl, 'blink')}
                    className="h-7 shrink-0 px-2.5 font-semibold"
                  >
                    {copiedKey === 'blink' ? (
                      <>
                        <Check className="size-3.5" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5" />
                        Copy
                      </>
                    )}
                  </Button>
                </div>
              </div>

              <DialogFooter className="sm:items-center sm:justify-between">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleCopy(receiptText, 'receipt')}
                  className="text-xs font-semibold"
                >
                  {copiedKey === 'receipt' ? (
                    <>
                      <Check className="size-3.5 text-primary" />
                      Receipt copied
                    </>
                  ) : (
                    <>
                      <Copy className="size-3.5" />
                      Copy summary
                    </>
                  )}
                </Button>

                <Button variant="link" size="sm" asChild className="px-0 text-xs font-semibold">
                  <a
                    href={`https://dial.to/?action=${encodeURIComponent(solanaPayUri)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open in dial.to
                    <ExternalLink className="size-3.5" />
                  </a>
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        {/* Inline Mainnet Swap Simulation Proof */}
        {previewError ? (
          <Alert variant="destructive" className="border-destructive/30 bg-destructive/[0.07]">
            <AlertTriangle className="size-4" />
            <AlertDescription className="text-xs">{previewError}</AlertDescription>
          </Alert>
        ) : null}

        {previewData ? (
          <div className="flex flex-col gap-3 rounded-xl border border-primary/25 bg-background/80 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge
                variant="secondary"
                className="border border-primary/30 bg-primary/10 text-[11px] font-semibold text-primary"
              >
                <ShieldCheck className="size-3" />
                {previewData.txBuilt ? 'Mainnet route verified' : 'Jupiter quote verified'}
              </Badge>
              {previewData.simulationSlot ? (
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  Slot #{previewData.simulationSlot.toLocaleString('en-US')}
                </span>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] text-muted-foreground">Shares quoted</span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {formatShares(previewData.sharesOut)} {previewData.symbol}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] text-muted-foreground">Network fee</span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {typeof previewData.networkFeeLocal === 'number'
                    ? formatFiat(previewData.networkFeeLocal, currency)
                    : '~0.00001 SOL'}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] text-muted-foreground">Transaction size</span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {previewData.txBytes ? `${previewData.txBytes} bytes (v0)` : 'Quote only'}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] text-muted-foreground">Compute budget</span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {previewData.computeUnitLimit
                    ? `${previewData.computeUnitLimit.toLocaleString('en-US')} CU`
                    : previewData.routeLabels.join(', ') || 'Jupiter'}
                </span>
              </div>
            </div>

            <Separator />

            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Route:{' '}
              <strong className="font-medium text-foreground">
                {previewData.routeLabels.join(' -> ') || 'Jupiter'}
              </strong>
              .{' '}
              {previewData.isDemoWallet
                ? 'Read-only simulation with a public reference wallet.'
                : 'Simulated for your connected Solana wallet.'}
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
