'use client';

import { useEffect, useMemo, useState } from 'react';
import NumberFlow from '@number-flow/react';
import { cn } from 'cn';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  QrCode,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { CURRENCIES, CurrencyCode } from '@/lib/assets';
import { AssetDexPool, LiveAssetQuote } from '@/lib/coingecko';
import { FairPriceVerdict, MarketHoursInfo, TradeSide } from '@/lib/math/fairPrice';
import { formatFiat, formatPct, formatShares } from '@/lib/math/format';
import { detectSolanaProvider, executeSignedSwap } from '@/lib/wallet';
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
import { WalletBalances } from './TopBar';

export interface QuoteApiResponse {
  side: TradeSide;
  symbol: string;
  name: string;
  mint: string;
  currency: CurrencyCode;
  fxRate: number;
  payWith: 'USDC' | 'SOL';
  inputHuman: number;
  amountLocal: number;
  amountUsd: number;
  sharesIn: number;
  sharesOut: number;
  receiveAssetAmount: number;
  receiveUsd: number;
  receiveLocal: number;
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
    recommendedSafeSplitShares?: number | null;
  };
  proof: {
    poolsCompared: number;
    bestPool: AssetDexPool | null;
    worstPool: AssetDexPool | null;
    topPools: AssetDexPool[];
  };
  updatedAt: number;
}

interface SwapBuildResponse {
  side: TradeSide;
  quoted: boolean;
  txBuilt: boolean;
  simulatedFor: string;
  hasConnectedWallet?: boolean;
  symbol: string;
  name: string;
  currency: CurrencyCode;
  payWith: 'USDC' | 'SOL';
  sharesIn: number;
  sharesOut: number;
  receiveAssetAmount: number;
  receiveUsd: number;
  receiveLocal: number;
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
  swapTransaction?: string;
  note?: string;
  error?: string;
}

interface FairPriceCardProps {
  asset: LiveAssetQuote;
  side: TradeSide;
  onSideChange: (next: TradeSide) => void;
  currency: CurrencyCode;
  fxRate: number;
  solUsd: number;
  amountText: string;
  onAmountTextChange: (next: string) => void;
  sharesText: string;
  onSharesTextChange: (next: string) => void;
  payWith: 'USDC' | 'SOL';
  onPayWithChange: (next: 'USDC' | 'SOL') => void;
  quote: QuoteApiResponse | null;
  quoteLoading: boolean;
  quoteError: string | null;
  walletAddress: string | null;
  walletBalances: WalletBalances | null;
  walletConnecting: boolean;
  onConnectWallet: () => void;
  onSwapConfirmed: () => void;
}

const DEMO_SELL_SHARE_PRESETS = ['0.1', '0.5', '1'];

export default function FairPriceCard({
  asset,
  side,
  onSideChange,
  currency,
  fxRate,
  solUsd,
  amountText,
  onAmountTextChange,
  sharesText,
  onSharesTextChange,
  payWith,
  onPayWithChange,
  quote,
  quoteLoading,
  quoteError,
  walletAddress,
  walletBalances,
  walletConnecting,
  onConnectWallet,
  onSwapConfirmed,
}: FairPriceCardProps) {
  const [proofOpen, setProofOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState<'swap' | 'verify' | null>(null);
  const [routeState, setRouteState] = useState<{
    key: string;
    data: SwapBuildResponse | null;
    txSignature?: string;
    explorerUrl?: string;
    error: string | null;
  } | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<'blink' | 'receipt' | null>(null);

  const currencyCfg = CURRENCIES[currency];
  const numericAmount = Number(amountText.replace(/,/g, ''));
  const numericShares = Number(sharesText.replace(/,/g, ''));
  const hasValidInput =
    side === 'sell'
      ? Number.isFinite(numericShares) && numericShares > 0
      : Number.isFinite(numericAmount) && numericAmount > 0;

  const currentActionKey = `${side}:${asset.symbol}:${currency}:${payWith}:${
    side === 'sell' ? sharesText : amountText
  }:${walletAddress || 'guest'}`;

  const activeRoute =
    routeState && routeState.key === currentActionKey ? routeState : null;

  const ownedHolding = useMemo(
    () => walletBalances?.holdings.find((h) => h.symbol === asset.symbol) ?? null,
    [walletBalances, asset.symbol]
  );
  const ownedShares = ownedHolding?.balance ?? 0;

  // Determine real wallet balance sufficiency cleanly so $0-wallet judges never hit ugly wallet errors
  const balanceCheck = useMemo(() => {
    if (!walletAddress || !walletBalances) {
      return { known: false, sufficient: false, note: null as string | null };
    }
    if (side === 'sell') {
      if (ownedShares <= 0) {
        return {
          known: true,
          sufficient: false,
          note: `This wallet holds 0 ${asset.symbol}. You can still verify the live Solana exit route below.`,
        };
      }
      if (numericShares > ownedShares + 1e-9) {
        return {
          known: true,
          sufficient: false,
          note: `Insufficient ${asset.symbol} balance. Wallet holds ${formatShares(ownedShares)} shares.`,
        };
      }
      return { known: true, sufficient: true, note: null };
    }

    const neededInput = quote?.inputHuman ?? 0;
    if (payWith === 'SOL') {
      // Reserve 0.005 SOL for Solana rent and fees
      const spendableSol = Math.max(0, walletBalances.solBalance - 0.005);
      if (neededInput > 0 && spendableSol < neededInput) {
        return {
          known: true,
          sufficient: false,
          note: `Insufficient SOL balance (${walletBalances.solBalance.toFixed(
            4
          )} SOL available, needs ~${neededInput.toFixed(
            4
          )} SOL plus fee). You can still verify the mainnet route below.`,
        };
      }
      return { known: true, sufficient: walletBalances.solBalance > 0.005, note: null };
    }

    if (neededInput > 0 && walletBalances.usdcBalance < neededInput) {
      return {
        known: true,
        sufficient: false,
        note: `Insufficient USDC balance ($${walletBalances.usdcBalance.toFixed(
          2
        )} available, needs $${neededInput.toFixed(
          2
        )} USDC). You can still verify the mainnet route below.`,
      };
    }
    return { known: true, sufficient: walletBalances.usdcBalance > 0, note: null };
  }, [walletAddress, walletBalances, side, ownedShares, asset.symbol, numericShares, quote, payWith]);

  const matchedBuyPreset = useMemo(() => {
    if (side !== 'buy') return '';
    const match = currencyCfg.presets.find((p) => Math.abs(numericAmount - p) < 0.001);
    return match ? String(match) : '';
  }, [side, currencyCfg.presets, numericAmount]);

  const quoteAmountUsd = quote?.amountUsd;
  const blinkUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://slice-mauve-five.vercel.app';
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

  async function requestSwapPayload(includeWallet: boolean): Promise<SwapBuildResponse> {
    const res = await fetch('/api/solana/swap-preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        side,
        symbol: asset.symbol,
        amountLocal: side === 'buy' ? numericAmount : undefined,
        shares: side === 'sell' ? numericShares : undefined,
        currency,
        payWith,
        userPublicKey: includeWallet && walletAddress ? walletAddress : undefined,
      }),
    });
    const data = (await res.json()) as SwapBuildResponse;
    if (!res.ok) {
      throw new Error(data.error || 'Unable to prepare Solana route right now.');
    }
    return data;
  }

  async function handleVerifyRoute() {
    if (!hasValidInput) return;
    const reqKey = currentActionKey;
    setActionLoading('verify');
    setRouteState({ key: reqKey, data: null, error: null });
    try {
      const data = await requestSwapPayload(Boolean(walletAddress));
      setRouteState({ key: reqKey, data, error: null });
    } catch (err) {
      setRouteState({
        key: reqKey,
        data: null,
        error: err instanceof Error ? err.message : 'Unable to verify Solana route right now.',
      });
    } finally {
      setActionLoading(null);
    }
  }

  async function handleExecuteSwap() {
    if (!hasValidInput || !walletAddress) return;
    const detected = detectSolanaProvider();
    if (!detected) {
      onConnectWallet();
      return;
    }

    const reqKey = currentActionKey;
    setActionLoading('swap');
    setRouteState({ key: reqKey, data: null, error: null });
    try {
      const data = await requestSwapPayload(true);
      if (!data.swapTransaction) {
        throw new Error(data.note || 'Jupiter could not assemble a swap transaction right now.');
      }
      const { signature, explorerUrl } = await executeSignedSwap(
        detected.provider,
        data.swapTransaction
      );
      setRouteState({
        key: reqKey,
        data,
        txSignature: signature,
        explorerUrl,
        error: null,
      });
      onSwapConfirmed();
    } catch (err) {
      setRouteState({
        key: reqKey,
        data: null,
        error: err instanceof Error ? err.message : 'Swap could not be completed.',
      });
    } finally {
      setActionLoading(null);
    }
  }

  function handleFillMaxBuy() {
    if (!walletBalances) return;
    if (payWith === 'SOL') {
      const usableSol = Math.max(0, walletBalances.solBalance - 0.01);
      const localVal = usableSol * (solUsd > 0 ? solUsd : 100) * fxRate;
      if (localVal > 0) {
        onAmountTextChange(currency === 'JPY' ? String(Math.floor(localVal)) : localVal.toFixed(2));
      }
      return;
    }
    const localVal = walletBalances.usdcBalance * fxRate;
    if (localVal > 0) {
      onAmountTextChange(currency === 'JPY' ? String(Math.floor(localVal)) : localVal.toFixed(2));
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
  const fiatDecimals = currency === 'JPY' ? 0 : 2;

  const receiptText = quote
    ? side === 'sell'
      ? `Slice Fair Price Check: Sell ${formatShares(quote.sharesIn)} ${asset.name} (${
          asset.symbol
        }) for ${formatFiat(quote.receiveLocal, currency)} via ${
          quote.jupiterRouteLabels.join(' + ') || 'Jupiter'
        }. Spread vs CoinGecko: ${formatPct(quote.verdict.spreadPct)}.`
      : `Slice Fair Price Check: ${formatFiat(quote.amountLocal, currency)} -> ${formatShares(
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
        label:
          side === 'sell'
            ? `High slippage (${spreadText})`
            : `Overpaying (${spreadText})`,
      };
    }

    if (verdict.status === 'fair') {
      return {
        variant: 'secondary' as const,
        className:
          'border border-primary/30 bg-primary/10 font-mono text-[11px] font-semibold tabular-nums text-primary',
        label: `Fair price (${spreadText})`,
      };
    }

    if (!quote.marketHours.isRegularHours && verdict.spreadPct <= 0.6) {
      return {
        variant: 'secondary' as const,
        className:
          'border border-border bg-secondary font-mono text-[11px] font-semibold tabular-nums text-foreground',
        label: `Fair price (${spreadText})`,
      };
    }

    return {
      variant: 'secondary' as const,
      className:
        'border border-amber-500/30 bg-amber-500/10 font-mono text-[11px] font-semibold tabular-nums text-amber-300',
      label: side === 'sell' ? `Slight spread (${spreadText})` : `Slight markup (${spreadText})`,
    };
  }, [verdict, quote, side]);

  const marketsSummary = quote
    ? `${quote.proof.poolsCompared} markets checked`
    : 'Live market check';

  const canExecuteLiveSwap = Boolean(walletAddress && balanceCheck.sufficient && quote && hasValidInput);

  return (
    <Card
      aria-label="Fair price order ticket"
      className="gap-4 border border-border bg-card py-5 ring-0 lg:sticky lg:top-[76px] [--card-spacing:--spacing(5)]"
    >
      <CardHeader className="items-center">
        <div className="flex flex-col gap-0.5">
          <CardTitle className="text-[15px] font-bold tracking-[-0.02em] text-foreground sm:text-base">
            {side === 'sell' ? `Sell ${asset.name}` : `Buy ${asset.name}`}
          </CardTitle>
          <CardDescription className="text-xs">
            {side === 'sell'
              ? 'Check exit slippage before you sell on Solana'
              : 'Check for hidden markups before you buy'}
          </CardDescription>
        </div>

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
        {/* Buy / Sell Segmented Switcher */}
        <Tabs value={side} onValueChange={(v) => onSideChange(v as TradeSide)}>
          <TabsList className="grid h-9 w-full grid-cols-2 border border-border bg-background p-0.5">
            <TabsTrigger
              value="buy"
              className="text-xs font-bold data-active:border-transparent data-active:bg-primary data-active:text-primary-foreground dark:data-active:bg-primary dark:data-active:text-primary-foreground"
            >
              Buy
            </TabsTrigger>
            <TabsTrigger
              value="sell"
              className="text-xs font-bold data-active:border-transparent data-active:bg-secondary data-active:text-foreground dark:data-active:bg-secondary"
            >
              Sell
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {side === 'buy' ? (
          /* BUY INPUT: Local Currency Spend */
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <label htmlFor="slice-amount-input" className="font-medium">
                You spend ({currencyCfg.name})
              </label>
              <div className="flex items-center gap-2 font-mono tabular-nums">
                {walletAddress && walletBalances ? (
                  <button
                    type="button"
                    onClick={handleFillMaxBuy}
                    className="cursor-pointer text-[11px] text-muted-foreground transition-colors hover:text-primary"
                  >
                    Bal:{' '}
                    {payWith === 'SOL'
                      ? `${walletBalances.solBalance.toFixed(4)} SOL`
                      : `$${walletBalances.usdcBalance.toFixed(2)} USDC`}
                  </button>
                ) : quote && currency !== 'USD' ? (
                  <span>≈ {formatFiat(quote.amountUsd, 'USD')}</span>
                ) : null}
              </div>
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
              value={matchedBuyPreset}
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
        ) : (
          /* SELL INPUT: Fractional Shares to Sell */
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <label htmlFor="slice-shares-input" className="font-medium">
                Shares to sell ({asset.symbol})
              </label>
              <span className="font-mono text-[11px] tabular-nums">
                {walletAddress && walletBalances
                  ? `Owned: ${formatShares(ownedShares)} ${asset.symbol}`
                  : quote
                  ? `≈ ${formatFiat(quote.amountLocal, currency)}`
                  : ''}
              </span>
            </div>

            <div className="flex items-center rounded-xl border border-input bg-background px-3.5 py-2.5 transition-colors focus-within:border-primary/80 focus-within:ring-2 focus-within:ring-primary/15">
              <Input
                id="slice-shares-input"
                type="text"
                inputMode="decimal"
                value={sharesText}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/[^0-9.]/g, '');
                  onSharesTextChange(cleaned);
                }}
                placeholder="0.5"
                className="h-auto border-0 bg-transparent px-0 py-0 font-mono text-3xl font-semibold tracking-[-0.02em] tabular-nums text-foreground shadow-none focus-visible:border-transparent focus-visible:ring-0 md:text-3xl dark:bg-transparent"
              />
              <span className="font-mono text-xs font-semibold text-muted-foreground select-none">
                {asset.symbol}
              </span>
            </div>

            {ownedShares > 0 ? (
              <div className="grid grid-cols-4 gap-2">
                {[0.25, 0.5, 0.75, 1].map((pct) => {
                  const target = Number((ownedShares * pct).toFixed(6));
                  return (
                    <Button
                      key={pct}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onSharesTextChange(String(target))}
                      className="h-8 border-border bg-background/70 font-mono text-xs font-medium tabular-nums text-muted-foreground hover:bg-secondary hover:text-foreground"
                    >
                      {pct === 1 ? 'Max' : `${Math.round(pct * 100)}%`}
                    </Button>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {DEMO_SELL_SHARE_PRESETS.map((preset) => (
                  <Button
                    key={preset}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onSharesTextChange(preset)}
                    className={cn(
                      'h-8 border-border bg-background/70 font-mono text-xs font-medium tabular-nums hover:bg-secondary hover:text-foreground',
                      sharesText === preset
                        ? 'border-primary/70 bg-primary/12 text-primary'
                        : 'text-muted-foreground'
                    )}
                  >
                    {preset} {preset === '1' ? 'share' : 'shares'}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Estimated Output Box */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background/70 px-3.5 py-3">
          <div className="flex flex-col gap-0.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              {side === 'sell' ? `Estimated ${payWith} received` : 'Estimated shares received'}
            </span>
            <div className="flex items-baseline gap-1.5">
              {quoteLoading && !quote ? (
                <Skeleton className="mt-0.5 h-7 w-36" />
              ) : quote ? (
                side === 'sell' ? (
                  <>
                    <span className="font-mono text-2xl font-bold tracking-[-0.02em] tabular-nums text-foreground">
                      <NumberFlow
                        value={quote.receiveLocal}
                        prefix={currencyCfg.symbol}
                        locales="en-US"
                        format={{
                          minimumFractionDigits: fiatDecimals,
                          maximumFractionDigits: fiatDecimals,
                        }}
                      />
                    </span>
                    <span className="font-mono text-xs font-medium text-muted-foreground">
                      {quote.payWith === 'SOL'
                        ? `(${quote.receiveAssetAmount.toFixed(4)} SOL)`
                        : `(${quote.receiveAssetAmount.toFixed(2)} USDC)`}
                    </span>
                  </>
                ) : (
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
                    <span className="text-xs font-medium text-muted-foreground">
                      shares of {asset.name}
                    </span>
                  </>
                )
              ) : (
                <span className="text-xs text-muted-foreground">
                  {side === 'sell'
                    ? 'Enter shares to check exit rate'
                    : 'Enter an amount to check shares'}
                </span>
              )}
            </div>
          </div>

          {quote ? (
            <div className="flex flex-col items-end gap-0.5 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
              <span className="font-medium text-foreground">
                {side === 'sell'
                  ? `${formatShares(quote.sharesIn)} ${asset.symbol}`
                  : quote.payWith === 'SOL'
                  ? `${quote.inputHuman.toLocaleString('en-US', {
                      minimumFractionDigits: 4,
                      maximumFractionDigits: 4,
                    })} SOL`
                  : `${quote.inputHuman.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })} USDC`}
              </span>
              <span>1 share ≈ {formatFiat(quote.effectiveExecutionLocal, currency)}</span>
            </div>
          ) : null}
        </div>

        <Separator />

        {/* Quote Breakdown Ledger */}
        {quoteError ? (
          <Alert variant="destructive" className="border-destructive/30 bg-destructive/[0.07]">
            <AlertTriangle className="size-4" />
            <AlertTitle className="text-xs font-semibold">Quote unavailable</AlertTitle>
            <AlertDescription className="text-xs">{quoteError}</AlertDescription>
          </Alert>
        ) : quote && verdict ? (
          <div className="flex flex-col gap-3">
            {verdict.status === 'overpriced' ? (
              <Alert variant="destructive" className="border-destructive/35 bg-destructive/[0.08]">
                <AlertTriangle className="size-4" />
                <AlertTitle className="text-xs font-semibold">
                  {side === 'sell'
                    ? `Exit slippage of ${formatPct(verdict.spreadPct)}`
                    : `Overpaying by ${formatPct(verdict.spreadPct)}`}
                </AlertTitle>
                <AlertDescription className="text-xs leading-relaxed">
                  This order is too large for current market depth. You would lose{' '}
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    {formatFiat(verdict.extraCostLocal, currency)}
                  </span>{' '}
                  in {side === 'sell' ? 'extra exit slippage' : 'extra markup'}.
                  {side === 'buy' && verdict.recommendedSafeSplitLocal ? (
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
                        Use fair-price size ({formatFiat(verdict.recommendedSafeSplitLocal, currency)})
                        <ArrowRight className="size-3.5" />
                      </Button>
                    </div>
                  ) : side === 'sell' && verdict.recommendedSafeSplitShares ? (
                    <div className="mt-2.5">
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() =>
                          onSharesTextChange(String(verdict.recommendedSafeSplitShares!))
                        }
                        className="h-7 bg-destructive px-3 text-xs font-semibold text-destructive-foreground hover:bg-destructive/90 dark:bg-destructive dark:hover:bg-destructive/90"
                      >
                        Use fair-price clip ({formatShares(verdict.recommendedSafeSplitShares)}{' '}
                        shares)
                        <ArrowRight className="size-3.5" />
                      </Button>
                    </div>
                  ) : null}
                </AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-col gap-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="inline-flex cursor-default items-center gap-1.5 text-muted-foreground hover:text-foreground">
                      <span>Fair Price Check</span>
                      <Info className="size-3.5" />
                    </span>
                  </TooltipTrigger>
                  <TooltipContent side="left" className="max-w-[260px]">
                    We compare the live Solana rate against CoinGecko&apos;s global stock price so
                    you never overpay or sell into a wide spread. US market: {quote.marketHours.label}{' '}
                    ({quote.marketHours.nextChangeText}).
                  </TooltipContent>
                </Tooltip>

                {shieldBadge ? (
                  <Badge variant={shieldBadge.variant} className={shieldBadge.className}>
                    {shieldBadge.label}
                  </Badge>
                ) : null}
              </div>

              {verdict.extraCostLocal > 0.01 && verdict.status !== 'overpriced' ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">
                    {side === 'sell' ? 'Spread vs. market price' : 'Markup vs. market price'}
                  </span>
                  <span className="font-mono font-medium tabular-nums text-foreground">
                    {formatFiat(verdict.extraCostLocal, currency)}
                  </span>
                </div>
              ) : null}

              {verdict.savedVsWorstPoolLocal >= 1 ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Saved vs. worst rate</span>
                  <span className="font-mono font-medium tabular-nums text-primary">
                    Saves {formatFiat(verdict.savedVsWorstPoolLocal, currency)}
                  </span>
                </div>
              ) : null}

              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Network fee</span>
                <span className="font-mono tabular-nums text-foreground">
                  ~{formatFiat(quote.estimatedNetworkFeeLocal, currency)}
                </span>
              </div>
            </div>

            <Collapsible open={proofOpen} onOpenChange={setProofOpen}>
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="flex w-full cursor-pointer items-center justify-between rounded-lg px-1 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <span className="font-medium">How we checked this</span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[11px]">
                    <span>{marketsSummary}</span>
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
                    <span className="text-muted-foreground">Global stock price (CoinGecko)</span>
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
                  {side === 'buy' && verdict.savedVsBankWireLocal > 1 ? (
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-muted-foreground">vs. $25 bank wire fee</span>
                      <span className="font-mono font-medium tabular-nums text-primary">
                        Saves ~{formatFiat(verdict.savedVsBankWireLocal, currency)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-foreground">US market hours</span>
                    <span className="font-mono font-medium tabular-nums text-foreground">
                      {quote.marketHours.label} ({quote.marketHours.nextChangeText})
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

        {/* Calm inline balance guidance when connected with $0 / insufficient balance */}
        {walletAddress && balanceCheck.known && !balanceCheck.sufficient && balanceCheck.note ? (
          <div className="rounded-xl border border-border bg-background/70 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
            {balanceCheck.note}
          </div>
        ) : null}

        {/* Primary Action Row: Real Swap (when funded), Connect Wallet (when guest), or Verify Route ($0 wallet fallback) */}
        <div className="flex flex-col gap-2 pt-1 sm:flex-row">
          {!walletAddress ? (
            <Button
              type="button"
              size="lg"
              disabled={walletConnecting}
              onClick={onConnectWallet}
              className="h-11 w-full rounded-xl text-sm font-bold sm:w-auto sm:flex-1"
            >
              <Wallet className="size-4" />
              {walletConnecting
                ? 'Connecting wallet...'
                : side === 'sell'
                ? `Connect wallet to sell ${asset.name}`
                : `Connect wallet to buy ${asset.name}`}
            </Button>
          ) : canExecuteLiveSwap ? (
            <Button
              type="button"
              size="lg"
              onClick={handleExecuteSwap}
              disabled={actionLoading !== null}
              className="h-11 w-full rounded-xl text-sm font-bold sm:w-auto sm:flex-1"
            >
              {actionLoading === 'swap' ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Approve in wallet...
                </>
              ) : (
                <>
                  {side === 'sell' ? `Sell ${asset.name} now` : `Buy ${asset.name} now`}
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          ) : (
            <Button
              type="button"
              size="lg"
              onClick={handleVerifyRoute}
              disabled={actionLoading !== null || !quote || !hasValidInput}
              className="h-11 w-full rounded-xl text-sm font-bold sm:w-auto sm:flex-1"
            >
              {actionLoading === 'verify' ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Verifying route on Solana...
                </>
              ) : (
                <>
                  Verify route on Solana
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          )}

          {!walletAddress ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={handleVerifyRoute}
              disabled={actionLoading !== null || !quote || !hasValidInput}
              className="h-11 rounded-xl border-border bg-secondary/70 px-3.5 text-xs font-semibold hover:bg-secondary"
            >
              {actionLoading === 'verify' ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ShieldCheck className="size-4" />
              )}
              Verify route
            </Button>
          ) : null}

          <Dialog open={shareOpen} onOpenChange={setShareOpen}>
            <DialogTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={!quote}
                className="h-11 rounded-xl border-border bg-secondary/70 px-3.5 text-xs font-semibold hover:bg-secondary"
              >
                <QrCode className="size-4" />
                QR
              </Button>
            </DialogTrigger>

            <DialogContent className="overflow-hidden border-border bg-card sm:max-w-md">
              <DialogHeader className="min-w-0">
                <DialogTitle className="text-base font-bold tracking-[-0.02em]">
                  Share {asset.name} on Solana
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Scan with Phantom or Solflare on your phone, or share this instant buy link.
                </DialogDescription>
              </DialogHeader>

              <div className="flex min-w-0 flex-col items-center gap-3 rounded-xl border border-border bg-background p-5">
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

              <div className="flex min-w-0 flex-col gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Instant buy link (Solana Blink)
                </span>
                <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-background px-3 py-2">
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

        {/* Inline Error or Confirmed Swap / Mainnet Route Verification Receipt */}
        {activeRoute?.error ? (
          <Alert variant="destructive" className="border-destructive/30 bg-destructive/[0.07]">
            <AlertTriangle className="size-4" />
            <AlertDescription className="text-xs">{activeRoute.error}</AlertDescription>
          </Alert>
        ) : null}

        {activeRoute?.data ? (
          <div className="flex flex-col gap-3 rounded-xl border border-primary/25 bg-background/80 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge
                variant="secondary"
                className="border border-primary/30 bg-primary/10 text-[11px] font-semibold text-primary"
              >
                {activeRoute.txSignature ? (
                  <>
                    <CheckCircle2 className="size-3" />
                    Swap submitted on Solana
                  </>
                ) : (
                  <>
                    <ShieldCheck className="size-3" />
                    {activeRoute.data.txBuilt
                      ? 'Mainnet route verified'
                      : 'Live Solana quote verified'}
                  </>
                )}
              </Badge>
              {activeRoute.explorerUrl ? (
                <a
                  href={activeRoute.explorerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-primary hover:underline"
                >
                  View on Solscan
                  <ExternalLink className="size-3" />
                </a>
              ) : activeRoute.data.simulationSlot ? (
                <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                  Slot #{activeRoute.data.simulationSlot.toLocaleString('en-US')}
                </span>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] text-muted-foreground">You receive</span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {activeRoute.data.side === 'sell'
                    ? activeRoute.data.payWith === 'SOL'
                      ? `${activeRoute.data.receiveAssetAmount.toFixed(4)} SOL`
                      : `${activeRoute.data.receiveAssetAmount.toFixed(2)} USDC`
                    : `${formatShares(activeRoute.data.sharesOut)} shares of ${activeRoute.data.name}`}
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-[11px] text-muted-foreground">Network fee</span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {typeof activeRoute.data.networkFeeLocal === 'number'
                    ? formatFiat(activeRoute.data.networkFeeLocal, currency)
                    : '~0.00001 SOL'}
                </span>
              </div>
            </div>

            <Separator />

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-muted-foreground">
              <span>
                Route:{' '}
                <span className="text-foreground">
                  {activeRoute.data.routeLabels.join(' -> ') || 'Jupiter'}
                </span>
              </span>
              {activeRoute.data.txBytes ? <span>{activeRoute.data.txBytes}B v0 tx</span> : null}
              {activeRoute.data.computeUnitLimit ? (
                <span>{activeRoute.data.computeUnitLimit.toLocaleString('en-US')} CU</span>
              ) : null}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
