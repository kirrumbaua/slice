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
  Gift,
  Info,
  Loader2,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { CURRENCIES, CurrencyCode, SOL_MINT, USDC_MINT } from '@/lib/assets';
import { AssetDexPool, LiveAssetQuote } from '@/lib/coingecko';
import { FairPriceVerdict, MarketHoursInfo, TradeSide } from '@/lib/math/fairPrice';
import { formatFiat, formatPct, formatShares } from '@/lib/math/format';
import { PracticeAccount, PracticeTradeRecord, sanitizeDecimalInput } from '@/lib/math/practice';
import { PayTokenOption } from '@/lib/math/walletDigest';
import { detectSolanaProvider, executeSignedSwap } from '@/lib/wallet';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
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
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { IssuerMatchView } from './AssetHeader';
import { AccountMode, WalletBalances } from './TopBar';

export interface QuoteApiResponse {
  side: TradeSide;
  symbol: string;
  name: string;
  mint: string;
  decimals: number;
  currency: CurrencyCode;
  fxRate: number;
  payWith: string;
  payMint: string;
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
  isEquityHoursRelevant?: boolean;
  issuerMatch: IssuerMatchView | null;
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
  payWith: string;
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
  accountMode: AccountMode;
  onAccountModeChange: (next: AccountMode) => void;
  practiceAccount: PracticeAccount;
  onExecutePracticeTrade: (params: {
    side: TradeSide;
    spendUsd: number;
    unitsToSell: number;
    executionPriceUsd: number;
    savedUsd: number;
    mint: string;
    symbol: string;
    issuerLabel?: string;
  }) => { ok: boolean; trade?: PracticeTradeRecord; error?: string };
  onOpenPortfolio: () => void;
  currency: CurrencyCode;
  fxRate: number;
  solUsd: number;
  amountText: string;
  onAmountTextChange: (next: string) => void;
  sharesText: string;
  onSharesTextChange: (next: string) => void;
  payWith: string;
  onPayWithChange: (next: string) => void;
  customPayToken: PayTokenOption | null;
  walletPayOptions: PayTokenOption[];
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
  accountMode,
  onAccountModeChange,
  practiceAccount,
  onExecutePracticeTrade,
  onOpenPortfolio,
  currency,
  fxRate,
  solUsd,
  amountText,
  onAmountTextChange,
  sharesText,
  onSharesTextChange,
  payWith,
  onPayWithChange,
  customPayToken,
  walletPayOptions,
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
  const [techDetailsOpen, setTechDetailsOpen] = useState(false);
  const [fairInfoOpen, setFairInfoOpen] = useState(false);
  const [actionLoading, setActionLoading] = useState<'swap' | 'verify' | null>(null);
  const [routeState, setRouteState] = useState<{
    key: string;
    data: SwapBuildResponse | null;
    txSignature?: string;
    explorerUrl?: string;
    error: string | null;
  } | null>(null);
  const [practiceFeedback, setPracticeFeedback] = useState<{
    key: string;
    trade?: PracticeTradeRecord;
    error?: string;
  } | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<'blink' | 'receipt' | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  const currencyCfg = CURRENCIES[currency];
  const numericAmount = Number(amountText.replace(/,/g, ''));
  const numericShares = Number(sharesText.replace(/,/g, ''));
  const hasValidInput =
    side === 'sell'
      ? Number.isFinite(numericShares) && numericShares > 0
      : Number.isFinite(numericAmount) && numericAmount > 0;

  const activeOutputMint = quote?.mint || asset.mint;
  const activeOutputDecimals = quote?.decimals ?? asset.decimals;
  const activeSymbol = quote?.symbol || asset.symbol;
  const unitWord =
    asset.unitLabel === 'oz' ? 'oz' : asset.unitLabel === 'coin' ? 'coins' : 'shares';

  const currentActionKey = `${accountMode}:${side}:${activeOutputMint}:${currency}:${payWith}:${
    side === 'sell' ? sharesText : amountText
  }:${walletAddress || 'guest'}`;

  const activeRoute = routeState && routeState.key === currentActionKey ? routeState : null;
  const activePracticeFeedback =
    practiceFeedback && practiceFeedback.key === currentActionKey ? practiceFeedback : null;

  const practicePosition = useMemo(
    () =>
      practiceAccount.positions.find(
        (p) => p.mint === activeOutputMint || p.mint === asset.mint || p.symbol === asset.symbol
      ) ?? null,
    [practiceAccount.positions, activeOutputMint, asset.mint, asset.symbol]
  );

  const ownedRealHolding = useMemo(
    () =>
      walletBalances?.holdings.find(
        (h) => h.mint === activeOutputMint || h.symbol === asset.symbol
      ) ?? null,
    [walletBalances, activeOutputMint, asset.symbol]
  );

  const ownedUnits =
    accountMode === 'practice'
      ? practicePosition?.units ?? 0
      : ownedRealHolding?.balance ?? 0;

  // Wallet balance sufficiency check in Real Wallet mode
  const balanceCheck = useMemo(() => {
    if (accountMode === 'practice') {
      if (side === 'sell') {
        if (ownedUnits <= 0) {
          return {
            known: true,
            sufficient: false,
            note: `You do not own any ${asset.name} in Practice mode yet. Buy a practice slice first or preview live exit rates below.`,
          };
        }
        if (numericShares > ownedUnits + 1e-8) {
          return {
            known: true,
            sufficient: false,
            note: `Practice balance holds ${formatShares(ownedUnits)} ${unitWord}. Choose a smaller amount to sell.`,
          };
        }
        return { known: true, sufficient: true, note: null };
      }

      const neededUsd = quote?.amountUsd ?? (fxRate > 0 ? numericAmount / fxRate : 0);
      if (neededUsd > practiceAccount.cashUsd + 0.01) {
        return {
          known: true,
          sufficient: false,
          note: `Practice cash left is ${formatFiat(
            practiceAccount.cashUsd * fxRate,
            currency
          )}. Lower the amount or reset practice cash in My Money.`,
        };
      }
      return { known: true, sufficient: true, note: null };
    }

    if (!walletAddress || !walletBalances) {
      return { known: false, sufficient: false, note: null as string | null };
    }

    if (side === 'sell') {
      if (ownedUnits <= 0) {
        return {
          known: true,
          sufficient: false,
          note: `Your wallet holds 0 ${activeSymbol}. You can still preview the live exit quote below.`,
        };
      }
      if (numericShares > ownedUnits + 1e-9) {
        return {
          known: true,
          sufficient: false,
          note: `Wallet holds ${formatShares(ownedUnits)} ${unitWord}. Lower the amount to match your balance.`,
        };
      }
      return { known: true, sufficient: true, note: null };
    }

    const neededInput = quote?.inputHuman ?? 0;
    if (customPayToken) {
      if (neededInput > 0 && customPayToken.balance < neededInput) {
        return {
          known: true,
          sufficient: false,
          note: `Not enough ${customPayToken.symbol} (${customPayToken.balance.toFixed(
            4
          )} available). Switch payment coin or lower the amount.`,
        };
      }
      return { known: true, sufficient: customPayToken.balance > 0, note: null };
    }

    if (payWith === 'SOL') {
      const spendableSol = Math.max(0, walletBalances.solBalance - 0.005);
      if (neededInput > 0 && spendableSol < neededInput) {
        return {
          known: true,
          sufficient: false,
          note: `Available Solana balance is ${walletBalances.solBalance.toFixed(
            4
          )} SOL. You can still preview the live order below.`,
        };
      }
      return { known: true, sufficient: walletBalances.solBalance > 0.005, note: null };
    }

    if (neededInput > 0 && walletBalances.usdcBalance < neededInput) {
      return {
        known: true,
        sufficient: false,
        note: `Available Digital Dollar balance is $${walletBalances.usdcBalance.toFixed(
          2
        )}. You can still preview the live order below.`,
      };
    }
    return { known: true, sufficient: walletBalances.usdcBalance > 0, note: null };
  }, [
    accountMode,
    side,
    ownedUnits,
    asset.name,
    numericShares,
    unitWord,
    quote,
    fxRate,
    numericAmount,
    practiceAccount.cashUsd,
    currency,
    walletAddress,
    walletBalances,
    activeSymbol,
    customPayToken,
    payWith,
  ]);

  const matchedBuyPreset = useMemo(() => {
    if (side !== 'buy') return '';
    const match = currencyCfg.presets.find((p) => Math.abs(numericAmount - p) < 0.001);
    return match ? String(match) : '';
  }, [side, currencyCfg.presets, numericAmount]);

  const matchedSellPreset = useMemo(() => {
    if (side !== 'sell') return '';
    if (ownedUnits > 0) {
      for (const pct of [0.25, 0.5, 0.75, 1]) {
        const target = Number((ownedUnits * pct).toFixed(6));
        if (Math.abs(numericShares - target) < 0.0005) return String(pct);
      }
      return '';
    }
    return DEMO_SELL_SHARE_PRESETS.includes(sharesText) ? sharesText : '';
  }, [side, ownedUnits, numericShares, sharesText]);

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
      width: 220,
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
        symbol: activeSymbol,
        name: asset.name,
        outputMint: activeOutputMint,
        outputDecimals: activeOutputDecimals,
        amountLocal: side === 'buy' ? numericAmount : undefined,
        shares: side === 'sell' ? numericShares : undefined,
        currency,
        payWith,
        payMint: customPayToken?.mint,
        payDecimals: customPayToken?.decimals,
        payPriceUsd: customPayToken?.priceUsd,
        userPublicKey: includeWallet && walletAddress ? walletAddress : undefined,
      }),
    });
    const data = (await res.json()) as SwapBuildResponse;
    if (!res.ok) {
      throw new Error(data.error || 'Unable to prepare your live order right now.');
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
        error: err instanceof Error ? err.message : 'Unable to preview live order right now.',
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
        throw new Error(data.note || 'Could not assemble a ready-to-sign order right now.');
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
        error: err instanceof Error ? err.message : 'Order could not be completed.',
      });
    } finally {
      setActionLoading(null);
    }
  }

  function handlePracticeSubmit() {
    if (!hasValidInput || !quote) return;
    const savedUsd =
      (quote.verdict.savedVsWorstPoolUsd || 0) +
      (quote.issuerMatch && fxRate > 0 ? quote.issuerMatch.savedOnOrderVsWorstLocal / fxRate : 0);

    const res = onExecutePracticeTrade({
      side,
      spendUsd: quote.amountUsd,
      unitsToSell: numericShares,
      executionPriceUsd: quote.effectiveExecutionUsd,
      savedUsd,
      mint: activeOutputMint,
      symbol: quote.issuerMatch?.pickedSymbol || activeSymbol,
      issuerLabel: quote.issuerMatch?.pickedIssuer,
    });

    setPracticeFeedback({
      key: currentActionKey,
      trade: res.trade,
      error: res.error,
    });
  }

  function handleFillMaxBuy() {
    if (accountMode === 'practice') {
      const localVal = practiceAccount.cashUsd * fxRate;
      if (localVal > 0) {
        onAmountTextChange(currency === 'JPY' ? String(Math.floor(localVal)) : localVal.toFixed(2));
      }
      return;
    }
    if (!walletBalances) return;
    if (customPayToken) {
      const localVal = customPayToken.valueUsd * fxRate;
      if (localVal > 0) {
        onAmountTextChange(currency === 'JPY' ? String(Math.floor(localVal)) : localVal.toFixed(2));
      }
      return;
    }
    if (payWith === 'SOL') {
      if (solUsd <= 0) return;
      const usableSol = Math.max(0, walletBalances.solBalance - 0.01);
      const localVal = usableSol * solUsd * fxRate;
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
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopyError('Clipboard access was blocked by your browser. Select and copy the link manually.');
    }
  }

  const verdict = quote?.verdict;
  const shareDigits = quote && quote.sharesOut > 0 && quote.sharesOut < 0.01 ? 6 : 4;
  const fiatDecimals = currency === 'JPY' ? 0 : 2;
  const availablePayOptions = useMemo(() => {
    const base: Array<{ value: string; label: string }> = [
      { value: 'USDC', label: 'Digital Dollar (USDC)' },
    ];
    if (activeOutputMint !== SOL_MINT) {
      base.push({ value: 'SOL', label: 'Solana (SOL)' });
    }
    for (const opt of walletPayOptions) {
      if (
        opt.mint === USDC_MINT ||
        opt.mint === SOL_MINT ||
        opt.mint === activeOutputMint ||
        base.some((b) => b.value === opt.symbol)
      ) {
        continue;
      }
      base.push({
        value: opt.symbol,
        label: `${opt.symbol} ($${opt.valueUsd.toFixed(0)} held)`,
      });
    }
    return base;
  }, [activeOutputMint, walletPayOptions]);

  const receiptText = quote
    ? side === 'sell'
      ? `Slice Fair Price Check: Sell ${formatShares(quote.sharesIn)} ${asset.name} for ${formatFiat(
          quote.receiveLocal,
          currency
        )}. Spread vs CoinGecko: ${formatPct(quote.verdict.spreadPct)}.`
      : `Slice Gift & Price Check: ${formatFiat(quote.amountLocal, currency)} of ${asset.name}${
          quote.issuerMatch ? ` via ${quote.issuerMatch.pickedIssuer}` : ''
        } (${formatShares(quote.sharesOut)} ${unitWord}). Spread vs CoinGecko: ${formatPct(
          quote.verdict.spreadPct
        )}. Link: ${blinkUrl}`
    : '';

  const shieldBadge = useMemo(() => {
    if (!verdict || !quote) return null;
    const spreadText = `${verdict.spreadPct >= 0 ? '+' : ''}${verdict.spreadPct.toFixed(2)}%`;

    if (verdict.status === 'overpriced') {
      return {
        variant: 'destructive' as const,
        className: 'font-mono text-xs font-semibold tabular-nums',
        label:
          side === 'sell' ? `High discount (${spreadText})` : `Overpaying (${spreadText})`,
      };
    }

    if (verdict.status === 'fair') {
      return {
        variant: 'secondary' as const,
        className:
          'border border-primary/30 bg-primary/10 font-mono text-xs font-semibold tabular-nums text-primary',
        label: `Fair price (${spreadText})`,
      };
    }

    if (quote.isEquityHoursRelevant && !quote.marketHours.isRegularHours && verdict.spreadPct <= 0.6) {
      return {
        variant: 'secondary' as const,
        className:
          'border border-border bg-secondary font-mono text-xs font-semibold tabular-nums text-foreground',
        label: `Fair price (${spreadText})`,
      };
    }

    return {
      variant: 'secondary' as const,
      className:
        'border border-amber-500/30 bg-amber-500/10 font-mono text-xs font-semibold tabular-nums text-amber-300',
      label: side === 'sell' ? `Slight spread (${spreadText})` : `Slight markup (${spreadText})`,
    };
  }, [verdict, quote, side]);

  const marketsSummary = quote
    ? `${quote.proof.poolsCompared} ${quote.proof.poolsCompared === 1 ? 'market' : 'markets'} checked`
    : 'Live market check';

  const canExecuteLiveSwap = Boolean(
    accountMode === 'wallet' && walletAddress && balanceCheck.sufficient && quote && hasValidInput
  );
  const canExecutePractice = Boolean(
    accountMode === 'practice' && balanceCheck.sufficient && quote && hasValidInput
  );

  return (
    <Card
      aria-label="Fair price order ticket"
      className="gap-4 border border-border bg-card py-5 ring-0 lg:sticky lg:top-[76px] [--card-spacing:--spacing(5)]"
    >
      <CardHeader className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <CardTitle className="text-base font-bold tracking-[-0.02em] text-foreground">
              {side === 'sell' ? `Sell ${asset.name}` : `Buy ${asset.name}`}
            </CardTitle>
            <CardDescription className="text-xs">
              {accountMode === 'practice'
                ? 'Free practice account using real live prices'
                : side === 'sell'
                ? 'Check fair exit pricing before you sell'
                : 'Best issuer and fair price checked live'}
            </CardDescription>
          </div>

          {/* Mobile Account Mode Switch (visible below md where TopBar switcher hides) */}
          <div className="flex shrink-0 items-center gap-0.5 rounded-lg border border-border bg-background p-0.5 md:hidden">
            <button
              type="button"
              onClick={() => onAccountModeChange('practice')}
              className={cn(
                'cursor-pointer rounded-md px-2 py-1 text-xs font-semibold',
                accountMode === 'practice'
                  ? 'bg-primary/15 text-primary'
                  : 'text-muted-foreground'
              )}
            >
              Practice
            </button>
            <button
              type="button"
              onClick={() => onAccountModeChange('wallet')}
              className={cn(
                'cursor-pointer rounded-md px-2 py-1 text-xs font-semibold',
                accountMode === 'wallet' ? 'bg-secondary text-foreground' : 'text-muted-foreground'
              )}
            >
              Real
            </button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {/* Buy / Sell Segmented Switcher */}
        <Tabs value={side} onValueChange={(v) => onSideChange(v as TradeSide)}>
          <TabsList className="grid h-10 w-full grid-cols-2 border border-border bg-background p-0.5">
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

        {/* Payment Method Row (shown cleanly in Real Wallet mode) */}
        {accountMode === 'wallet' ? (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-muted-foreground">
              {side === 'sell' ? 'Receive in' : 'Pay with'}
            </span>
            <Select value={payWith} onValueChange={onPayWithChange}>
              <SelectTrigger
                aria-label={side === 'sell' ? 'Receive currency' : 'Payment currency'}
                className="data-[size=default]:h-8 w-auto min-w-[168px] border-border bg-background px-2.5 text-xs font-semibold"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectGroup>
                  <SelectLabel>
                    {side === 'sell' ? 'Receive proceeds in' : 'Pay with any coin you hold'}
                  </SelectLabel>
                  {availablePayOptions.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className="text-xs">
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        ) : null}

        {side === 'buy' ? (
          /* BUY INPUT: Local Currency Spend */
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <label htmlFor="slice-amount-input" className="font-medium">
                You spend ({currencyCfg.name})
              </label>
              <div className="flex items-center gap-2 font-mono tabular-nums">
                {accountMode === 'practice' ? (
                  <button
                    type="button"
                    onClick={handleFillMaxBuy}
                    className="cursor-pointer text-xs text-primary transition-colors hover:underline"
                  >
                    Practice cash: {formatFiat(practiceAccount.cashUsd * fxRate, currency)}
                  </button>
                ) : walletAddress && walletBalances ? (
                  <button
                    type="button"
                    onClick={handleFillMaxBuy}
                    disabled={payWith === 'SOL' && solUsd <= 0}
                    className="cursor-pointer text-xs text-muted-foreground transition-colors hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Balance:{' '}
                    {customPayToken
                      ? `${customPayToken.balance.toFixed(4)} ${customPayToken.symbol}`
                      : payWith === 'SOL'
                      ? solUsd > 0
                        ? `${walletBalances.solBalance.toFixed(4)} SOL`
                        : 'SOL price loading'
                      : `$${walletBalances.usdcBalance.toFixed(2)}`}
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
                onChange={(e) => onAmountTextChange(sanitizeDecimalInput(e.target.value))}
                placeholder={String(currencyCfg.defaultAmount)}
                className="h-auto border-0 bg-transparent px-2 py-0 font-mono text-2xl font-semibold tracking-[-0.02em] tabular-nums text-foreground shadow-none focus-visible:border-transparent focus-visible:ring-0 sm:text-3xl dark:bg-transparent"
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
                  className="h-9 border-border bg-background/70 font-mono text-xs font-medium tabular-nums text-muted-foreground hover:bg-secondary hover:text-foreground data-[state=on]:border-primary/70 data-[state=on]:bg-primary/12 data-[state=on]:text-primary"
                >
                  {formatFiat(preset, currency, { decimals: 0 })}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        ) : (
          /* SELL INPUT: Fractional Units to Sell */
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <label htmlFor="slice-shares-input" className="font-medium">
                Amount to sell ({asset.name})
              </label>
              <span className="font-mono text-xs tabular-nums">
                {ownedUnits > 0
                  ? `Owned: ${formatShares(ownedUnits)} ${unitWord}`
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
                onChange={(e) => onSharesTextChange(sanitizeDecimalInput(e.target.value))}
                placeholder="0.5"
                className="h-auto border-0 bg-transparent px-0 py-0 font-mono text-2xl font-semibold tracking-[-0.02em] tabular-nums text-foreground shadow-none focus-visible:border-transparent focus-visible:ring-0 sm:text-3xl dark:bg-transparent"
              />
              <span className="font-mono text-xs font-semibold text-muted-foreground select-none">
                {unitWord}
              </span>
            </div>

            {ownedUnits > 0 ? (
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                spacing={2}
                value={matchedSellPreset}
                onValueChange={(val) => {
                  if (!val) return;
                  const pct = Number(val);
                  if (Number.isFinite(pct) && pct > 0) {
                    onSharesTextChange(String(Number((ownedUnits * pct).toFixed(6))));
                  }
                }}
                aria-label="Sell share presets"
                className="grid w-full grid-cols-4"
              >
                {[0.25, 0.5, 0.75, 1].map((pct) => (
                  <ToggleGroupItem
                    key={pct}
                    value={String(pct)}
                    className="h-9 border-border bg-background/70 font-mono text-xs font-medium tabular-nums text-muted-foreground hover:bg-secondary hover:text-foreground data-[state=on]:border-primary/70 data-[state=on]:bg-primary/12 data-[state=on]:text-primary"
                  >
                    {pct === 1 ? 'All' : `${Math.round(pct * 100)}%`}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            ) : (
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                spacing={2}
                value={matchedSellPreset}
                onValueChange={(val) => {
                  if (val) onSharesTextChange(val);
                }}
                aria-label="Sample sell amounts"
                className="grid w-full grid-cols-3"
              >
                {DEMO_SELL_SHARE_PRESETS.map((preset) => (
                  <ToggleGroupItem
                    key={preset}
                    value={preset}
                    className="h-9 border-border bg-background/70 font-mono text-xs font-medium tabular-nums text-muted-foreground hover:bg-secondary hover:text-foreground data-[state=on]:border-primary/70 data-[state=on]:bg-primary/12 data-[state=on]:text-primary"
                  >
                    {preset} {preset === '1' ? asset.unitLabel : unitWord}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
          </div>
        )}

        <Separator />

        {/* Flattened Estimated Output Row (zero nested card container) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-medium text-muted-foreground">
              {side === 'sell' ? 'Estimated cash received' : `Estimated ${asset.name} received`}
            </span>
            <div className="flex flex-wrap items-baseline gap-1.5">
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
                    {accountMode === 'wallet' ? (
                      <span className="font-mono text-xs font-medium text-muted-foreground">
                        {quote.payWith === 'SOL'
                          ? `(${quote.receiveAssetAmount.toFixed(4)} SOL)`
                          : `(${quote.receiveAssetAmount.toFixed(2)} USDC)`}
                      </span>
                    ) : null}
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
                    <span className="text-xs font-medium text-muted-foreground">{unitWord}</span>
                  </>
                )
              ) : (
                <span className="text-xs text-muted-foreground">
                  {side === 'sell'
                    ? 'Enter an amount to check exit value'
                    : 'Enter an amount to check live quote'}
                </span>
              )}
            </div>
          </div>

          {quote ? (
            <div className="flex flex-col items-end gap-0.5 text-right font-mono text-xs tabular-nums text-muted-foreground">
              <span className="font-medium text-foreground">
                1 {asset.unitLabel} ≈ {formatFiat(quote.effectiveExecutionLocal, currency)}
              </span>
              {quote.issuerMatch ? (
                <span className="font-sans text-xs text-primary">
                  via {quote.issuerMatch.pickedIssuer}
                </span>
              ) : null}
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
          <div className="flex flex-col gap-2.5">
            {verdict.status === 'overpriced' ? (
              <Alert variant="destructive" className="border-destructive/35 bg-destructive/[0.08]">
                <AlertTriangle className="size-4" />
                <AlertTitle className="text-xs font-semibold">
                  {side === 'sell'
                    ? `High exit discount of ${formatPct(verdict.spreadPct)}`
                    : `Overpaying by ${formatPct(verdict.spreadPct)}`}
                </AlertTitle>
                <AlertDescription className="text-xs leading-relaxed">
                  This order is too large for current pool depth. You would lose{' '}
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    {formatFiat(verdict.extraCostLocal, currency)}
                  </span>{' '}
                  in extra markup.
                  {side === 'buy' && verdict.recommendedSafeSplitLocal ? (
                    <div className="mt-2.5">
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() =>
                          onAmountTextChange(String(Math.round(verdict.recommendedSafeSplitLocal!)))
                        }
                        className="h-8 bg-destructive px-3 text-xs font-semibold text-destructive-foreground hover:bg-destructive/90"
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
                        className="h-8 bg-destructive px-3 text-xs font-semibold text-destructive-foreground hover:bg-destructive/90"
                      >
                        Use fair-price size ({formatShares(verdict.recommendedSafeSplitShares)}{' '}
                        {unitWord})
                        <ArrowRight className="size-3.5" />
                      </Button>
                    </div>
                  ) : null}
                </AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-col gap-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setFairInfoOpen((prev) => !prev)}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-muted-foreground hover:text-foreground"
                >
                  <span>Fair Price Check</span>
                  <Info className="size-3.5" />
                </button>

                {shieldBadge ? (
                  <Badge variant={shieldBadge.variant} className={shieldBadge.className}>
                    {shieldBadge.label}
                  </Badge>
                ) : null}
              </div>

              {fairInfoOpen ? (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  We compare live Solana rates and competing issuers against CoinGecko reference
                  prices so you never overpay in a thin market.
                </p>
              ) : null}

              {verdict.extraCostLocal > 0.01 && verdict.status !== 'overpriced' ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">
                    {side === 'sell' ? 'Spread vs. reference price' : 'Markup vs. reference price'}
                  </span>
                  <span className="font-mono font-medium tabular-nums text-foreground">
                    {formatFiat(verdict.extraCostLocal, currency)}
                  </span>
                </div>
              ) : null}

              {verdict.savedVsWorstPoolLocal >= 0.5 ? (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">Saved vs. worst Solana pool</span>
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
                  className="flex w-full cursor-pointer items-center justify-between rounded-lg py-1 text-xs text-muted-foreground transition-colors hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  <span className="font-medium">How we checked this</span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs">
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

              <CollapsibleContent className="border-t border-border pt-2.5">
                <div className="flex flex-col gap-2 text-xs">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-foreground">Global reference (CoinGecko)</span>
                    <span className="font-mono font-medium tabular-nums text-foreground">
                      {formatFiat(quote.referenceLocal, currency)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-muted-foreground">Matched Solana rate</span>
                    <span className="text-right font-mono font-medium tabular-nums text-foreground">
                      {formatFiat(quote.effectiveExecutionLocal, currency)}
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

        {/* Calm inline balance guidance */}
        {balanceCheck.known && !balanceCheck.sufficient && balanceCheck.note ? (
          <p className="text-xs leading-relaxed text-muted-foreground">{balanceCheck.note}</p>
        ) : null}

        {/* Primary Action Button */}
        <div className="flex flex-col gap-2 pt-1">
          {accountMode === 'practice' ? (
            <Button
              type="button"
              size="lg"
              disabled={!canExecutePractice || quoteLoading}
              onClick={handlePracticeSubmit}
              className="h-11 w-full rounded-xl text-sm font-bold"
            >
              <Sparkles className="size-4" />
              {side === 'sell'
                ? `Sell ${asset.name} (Practice)`
                : `Buy ${asset.name} (Practice)`}
              <ArrowRight className="size-4" />
            </Button>
          ) : !walletAddress ? (
            <Button
              type="button"
              size="lg"
              disabled={walletConnecting}
              onClick={onConnectWallet}
              className="h-11 w-full rounded-xl text-sm font-bold"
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
              className="h-11 w-full rounded-xl text-sm font-bold"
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
              className="h-11 w-full rounded-xl text-sm font-bold"
            >
              {actionLoading === 'verify' ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  Checking live Solana order...
                </>
              ) : (
                <>
                  Preview live order
                  <ArrowRight className="size-4" />
                </>
              )}
            </Button>
          )}

          {/* Secondary Action Row (2 equal columns on mobile and desktop) */}
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={handleVerifyRoute}
              disabled={actionLoading !== null || !quote || !hasValidInput}
              className="h-10 rounded-xl border-border bg-secondary/70 px-3 text-xs font-semibold hover:bg-secondary"
            >
              {actionLoading === 'verify' ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <ShieldCheck className="size-4" />
              )}
              Preview order
            </Button>

            <Dialog open={shareOpen} onOpenChange={setShareOpen}>
              <DialogTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  disabled={!quote}
                  className="h-10 rounded-xl border-border bg-secondary/70 px-3 text-xs font-semibold hover:bg-secondary"
                >
                  <Gift className="size-4" />
                  Gift / Share
                </Button>
              </DialogTrigger>

              <DialogContent className="overflow-hidden border-border bg-card sm:max-w-md">
                <DialogHeader className="min-w-0">
                  <DialogTitle className="text-base font-bold tracking-[-0.02em]">
                    Gift or share a slice of {asset.name}
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    Scan with any Solana wallet app on your phone, or send this fair-price buy link
                    to a friend.
                  </DialogDescription>
                </DialogHeader>

                <div className="flex min-w-0 flex-col items-center gap-3 rounded-xl border border-border bg-background p-5">
                  {qrDataUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={qrDataUrl}
                      alt={`QR code to buy ${asset.name}`}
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
                    of {asset.name}
                    {quote?.issuerMatch ? ` via ${quote.issuerMatch.pickedIssuer}` : ''}
                  </div>
                </div>

                <div className="flex min-w-0 flex-col gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    Shareable payment link
                  </span>
                  <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-background px-3 py-2">
                    <code className="min-w-0 flex-1 truncate font-mono text-xs text-foreground">
                      {blinkUrl}
                    </code>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleCopy(blinkUrl, 'blink')}
                      className="h-7 shrink-0 px-2.5 text-xs font-semibold"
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

                {copyError ? (
                  <p className="text-xs text-destructive">{copyError}</p>
                ) : null}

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
                        Summary copied
                      </>
                    ) : (
                      <>
                        <Copy className="size-3.5" />
                        Copy receipt summary
                      </>
                    )}
                  </Button>

                  <Button variant="link" size="sm" asChild className="px-0 text-xs font-semibold">
                    <a
                      href={`https://dial.to/?action=${encodeURIComponent(solanaPayUri)}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open share link
                      <ExternalLink className="size-3.5" />
                    </a>
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Practice Order Filled Confirmation (Delight moment, flattened with Separator) */}
        {activePracticeFeedback?.error ? (
          <Alert variant="destructive" className="border-destructive/30 bg-destructive/[0.07]">
            <AlertTriangle className="size-4" />
            <AlertDescription className="text-xs">{activePracticeFeedback.error}</AlertDescription>
          </Alert>
        ) : activePracticeFeedback?.trade ? (
          <>
            <Separator />
            <div className="flex flex-col gap-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                  <CheckCircle2 className="size-4" />
                  Practice order filled at live price
                </span>
                <button
                  type="button"
                  onClick={onOpenPortfolio}
                  className="cursor-pointer font-semibold text-foreground underline underline-offset-4 hover:text-primary"
                >
                  View in My Money
                </button>
              </div>
              <p className="text-muted-foreground">
                {activePracticeFeedback.trade.side === 'buy'
                  ? `Bought ${formatShares(activePracticeFeedback.trade.units)} ${unitWord} of ${
                      activePracticeFeedback.trade.name
                    } for ${formatFiat(activePracticeFeedback.trade.totalUsd * fxRate, currency)}.`
                  : `Sold ${formatShares(activePracticeFeedback.trade.units)} ${unitWord} of ${
                      activePracticeFeedback.trade.name
                    } for ${formatFiat(activePracticeFeedback.trade.totalUsd * fxRate, currency)}.`}
                {activePracticeFeedback.trade.savedUsd >= 0.05
                  ? ` Saved ${formatFiat(
                      activePracticeFeedback.trade.savedUsd * fxRate,
                      currency
                    )} vs worst pool.`
                  : ''}
              </p>
            </div>
          </>
        ) : null}

        {/* Live Solana Preview / Confirmed Swap Receipt (Plain English first, technical details tucked) */}
        {activeRoute?.error ? (
          <Alert variant="destructive" className="border-destructive/30 bg-destructive/[0.07]">
            <AlertTriangle className="size-4" />
            <AlertDescription className="text-xs">{activeRoute.error}</AlertDescription>
          </Alert>
        ) : activeRoute?.data ? (
          <>
            <Separator />
            <div className="flex flex-col gap-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                  {activeRoute.txSignature ? (
                    <>
                      <CheckCircle2 className="size-4" />
                      Order confirmed on Solana
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="size-4" />
                      Live Solana order verified
                    </>
                  )}
                </span>

                {activeRoute.explorerUrl ? (
                  <a
                    href={activeRoute.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  >
                    View receipt
                    <ExternalLink className="size-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setTechDetailsOpen((prev) => !prev)}
                    className="cursor-pointer text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                  >
                    {techDetailsOpen ? 'Hide details' : 'Technical details'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-muted-foreground">You receive</span>
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    {activeRoute.data.side === 'sell'
                      ? formatFiat(activeRoute.data.receiveLocal, currency)
                      : `${formatShares(activeRoute.data.sharesOut)} ${unitWord}`}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-muted-foreground">Network fee</span>
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    {typeof activeRoute.data.networkFeeLocal === 'number'
                      ? formatFiat(activeRoute.data.networkFeeLocal, currency)
                      : '< $0.01'}
                  </span>
                </div>
              </div>

              {techDetailsOpen ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-2 font-mono text-xs text-muted-foreground">
                  <span>
                    Route: {activeRoute.data.routeLabels.join(' -> ') || 'Jupiter'}
                  </span>
                  {activeRoute.data.simulationSlot ? (
                    <span>Block {activeRoute.data.simulationSlot.toLocaleString('en-US')}</span>
                  ) : null}
                  {activeRoute.data.txBytes ? <span>{activeRoute.data.txBytes} bytes</span> : null}
                </div>
              ) : null}
            </div>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}
