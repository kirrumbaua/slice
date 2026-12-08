'use client';

import { useMemo, useState } from 'react';
import NumberFlow, { NumberFlowGroup } from '@number-flow/react';
import { cn } from 'cn';
import { ArrowRight, RefreshCw, RotateCcw, Search, Wallet } from 'lucide-react';
import { CURRENCIES, CurrencyCode } from '@/lib/assets';
import { LiveAssetQuote } from '@/lib/coingecko';
import { formatFiat, formatPct, formatShares } from '@/lib/math/format';
import { PracticeAccount, summarizePracticeAccount } from '@/lib/math/practice';
import { shortenAddress } from '@/lib/wallet';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import AssetIcon from './AssetIcon';
import { AccountMode, WalletBalances } from './TopBar';

interface PortfolioViewProps {
  assets: LiveAssetQuote[];
  solUsd: number;
  currency: CurrencyCode;
  fxRate: number;
  accountMode: AccountMode;
  practiceAccount: PracticeAccount;
  onResetPractice: () => void;
  walletAddress: string | null;
  inspectedAddress: string | null;
  walletBalances: WalletBalances | null;
  balancesLoading: boolean;
  balancesError: string | null;
  walletConnecting: boolean;
  onConnectWallet: () => void;
  onInspectAddress: (address: string) => void;
  onClearInspected: () => void;
  onRefreshBalances: () => void;
  onOpenTrade: (symbolOrMint: string, side: 'buy' | 'sell') => void;
}

export default function PortfolioView({
  assets,
  solUsd,
  currency,
  fxRate,
  accountMode,
  practiceAccount,
  onResetPractice,
  walletAddress,
  inspectedAddress,
  walletBalances,
  balancesLoading,
  balancesError,
  walletConnecting,
  onConnectWallet,
  onInspectAddress,
  onClearInspected,
  onRefreshBalances,
  onOpenTrade,
}: PortfolioViewProps) {
  const [addressInput, setAddressInput] = useState(inspectedAddress || '');
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const currencyCfg = CURRENCIES[currency];
  const fiatDecimals = currency === 'JPY' ? 0 : 2;
  const activeAddress = walletAddress || inspectedAddress;

  const livePricesByMint = useMemo(() => {
    const map: Record<string, { priceUsd: number; change24hPct: number }> = {};
    for (const a of assets) {
      map[a.mint] = { priceUsd: a.priceUsd, change24hPct: a.change24hPct };
    }
    return map;
  }, [assets]);

  const practiceSummary = useMemo(
    () => summarizePracticeAccount(practiceAccount, livePricesByMint),
    [practiceAccount, livePricesByMint]
  );

  const quickStartSymbols = ['NVDAx', 'USDY', 'PAXG', 'SOL'];
  const quickStartAssets = quickStartSymbols
    .map((sym) => assets.find((a) => a.symbol === sym))
    .filter((a): a is LiveAssetQuote => Boolean(a));

  const rwaRealHoldings = useMemo(() => {
    if (walletBalances?.rwaHoldings && walletBalances.rwaHoldings.length > 0) {
      return walletBalances.rwaHoldings;
    }
    if (!walletBalances) return [];
    return walletBalances.holdings.map((h) => {
      const a = assets.find((item) => item.symbol === h.symbol || item.mint === h.mint);
      const priceUsd = a?.priceUsd ?? 0;
      return {
        mint: h.mint,
        symbol: h.symbol,
        name: h.name,
        balance: h.balance,
        priceUsd,
        valueUsd: h.balance * priceUsd,
        decimals: a?.decimals ?? 8,
        change24hPct: a?.change24hPct ?? 0,
        imageUrl: a?.imageUrl ?? null,
        group: 'rwa' as const,
      };
    });
  }, [walletBalances, assets]);

  const cryptoRealHoldings = useMemo(
    () => walletBalances?.cryptoHoldings ?? [],
    [walletBalances]
  );

  const rwaTotalUsd =
    walletBalances?.rwaTotalUsd ??
    rwaRealHoldings.reduce((acc, item) => acc + item.valueUsd, 0);
  const usdcUsd = walletBalances?.usdcBalance ?? 0;
  const solValueUsd =
    solUsd > 0 ? (walletBalances?.solBalance ?? 0) * solUsd : 0;
  const cryptoAndCashUsd =
    walletBalances?.cryptoAndCashTotalUsd ?? usdcUsd + solValueUsd;
  const grandTotalLocal = (rwaTotalUsd + cryptoAndCashUsd) * fxRate;

  function handleInspectSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = addressInput.trim();
    if (!cleaned) return;
    onInspectAddress(cleaned);
  }

  return (
    <section aria-label="My Money" className="flex flex-col gap-6">
      {/* Clean Page Title (Account Mode switched from single TopBar control) */}
      <div>
        <h1 className="text-balance text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {accountMode === 'practice' ? 'Your Practice Money' : 'Your Solana Wallet'}
        </h1>
        <p className="mt-1 text-pretty text-sm text-muted-foreground">
          {accountMode === 'practice'
            ? practiceSummary.digestSentence
            : walletBalances?.summarySentence ||
              'Track stocks, US Treasuries, gold, and crypto side-by-side in your local currency.'}
        </p>
      </div>

      {accountMode === 'practice' ? (
        <>
          <Card className="rounded-2xl border border-border bg-card shadow-none ring-0">
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Total practice value
                </CardTitle>
                <div className="mt-2 font-mono text-4xl font-semibold tracking-tight tabular-nums text-foreground sm:text-[42px] sm:leading-none">
                  <NumberFlow
                    value={practiceSummary.totalValueUsd * fxRate}
                    prefix={currencyCfg.symbol}
                    locales="en-US"
                    format={{
                      minimumFractionDigits: fiatDecimals,
                      maximumFractionDigits: fiatDecimals,
                    }}
                  />
                </div>
              </div>

              <Dialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
                <DialogTrigger asChild>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="h-9 gap-1.5 rounded-full px-3.5 text-xs font-semibold"
                  >
                    <RotateCcw className="size-3.5 text-muted-foreground" />
                    Reset practice cash
                  </Button>
                </DialogTrigger>
                <DialogContent className="rounded-2xl border-border bg-card sm:max-w-sm">
                  <DialogHeader>
                    <DialogTitle className="text-balance text-base font-semibold tracking-tight">
                      Reset practice account to $1,000?
                    </DialogTitle>
                    <DialogDescription className="text-pretty text-xs">
                      This clears your practice holdings and restores your starting practice cash
                      balance. Real wallet balances are never affected.
                    </DialogDescription>
                  </DialogHeader>
                  <DialogFooter className="gap-2 sm:justify-end">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setResetDialogOpen(false)}
                      className="rounded-full px-4 text-xs font-semibold"
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        onResetPractice();
                        setResetDialogOpen(false);
                      }}
                      className="rounded-full bg-destructive px-4 text-xs font-semibold text-destructive-foreground hover:bg-destructive/90"
                    >
                      Reset to $1,000
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </CardHeader>

            <CardContent>
              <NumberFlowGroup>
                <div className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-3 sm:divide-x sm:divide-border">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-muted-foreground">Invested slices</span>
                    <span className="font-mono text-lg font-semibold tabular-nums text-foreground">
                      <NumberFlow
                        value={practiceSummary.investedValueUsd * fxRate}
                        prefix={currencyCfg.symbol}
                        locales="en-US"
                        format={{
                          minimumFractionDigits: fiatDecimals,
                          maximumFractionDigits: fiatDecimals,
                        }}
                      />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {practiceAccount.positions.length}{' '}
                      {practiceAccount.positions.length === 1 ? 'position' : 'positions'}
                    </span>
                  </div>

                  <div className="flex flex-col gap-0.5 sm:pl-5">
                    <span className="text-xs text-muted-foreground">Practice cash ready</span>
                    <span className="font-mono text-lg font-semibold tabular-nums text-foreground">
                      <NumberFlow
                        value={practiceAccount.cashUsd * fxRate}
                        prefix={currencyCfg.symbol}
                        locales="en-US"
                        format={{
                          minimumFractionDigits: fiatDecimals,
                          maximumFractionDigits: fiatDecimals,
                        }}
                      />
                    </span>
                    <span className="text-xs text-muted-foreground">Zero risk, live prices</span>
                  </div>

                  <div className="flex flex-col gap-0.5 sm:pl-5">
                    <span className="text-xs text-muted-foreground">Markups avoided</span>
                    <span className="font-mono text-lg font-semibold tabular-nums text-positive">
                      <NumberFlow
                        value={practiceAccount.totalSavedUsd * fxRate}
                        prefix={currencyCfg.symbol}
                        locales="en-US"
                        format={{
                          minimumFractionDigits: fiatDecimals,
                          maximumFractionDigits: fiatDecimals,
                        }}
                      />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Gain: {practiceSummary.totalGainUsd >= 0 ? '+' : '-'}
                      {formatFiat(Math.abs(practiceSummary.totalGainUsd * fxRate), currency, {
                        decimals: fiatDecimals,
                      })}
                    </span>
                  </div>
                </div>
              </NumberFlowGroup>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border border-border bg-card shadow-none ring-0">
            <CardHeader>
              <CardTitle className="text-balance text-base font-semibold tracking-tight">
                Your practice slices
              </CardTitle>
              <CardDescription className="text-pretty text-xs">
                Buy or sell anytime at live CoinGecko and Solana prices, or switch to Real Wallet
                in the top bar when you are ready.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {practiceAccount.positions.length > 0 ? (
                <div className="flex flex-col divide-y divide-border">
                  {practiceAccount.positions.map((pos) => {
                    const matched = assets.find(
                      (a) => a.mint === pos.mint || a.symbol === pos.symbol || a.name === pos.name
                    );
                    const liveUsd = matched?.priceUsd || pos.avgCostUsd;
                    const valueLocal = pos.units * liveUsd * fxRate;
                    const pnlPct =
                      pos.avgCostUsd > 0 ? ((liveUsd - pos.avgCostUsd) / pos.avgCostUsd) * 100 : 0;

                    return (
                      <div
                        key={pos.mint}
                        className="flex flex-wrap items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                      >
                        <div className="flex items-center gap-3">
                          <AssetIcon
                            asset={{
                              symbol: pos.symbol,
                              name: pos.name,
                              imageUrl: matched?.imageUrl ?? null,
                            }}
                            size={36}
                          />
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-foreground">
                                {pos.name}
                              </span>
                              <span className="font-mono text-xs text-muted-foreground">
                                {pos.symbol}
                              </span>
                              {pos.issuerLabel ? (
                                <span className="text-xs font-medium text-positive">
                                  via {pos.issuerLabel}
                                </span>
                              ) : null}
                            </div>
                            <div className="font-mono text-xs tabular-nums text-muted-foreground">
                              {formatShares(pos.units)} at {formatFiat(liveUsd * fxRate, currency)}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-4">
                          <div className="text-right font-mono tabular-nums">
                            <div className="text-sm font-semibold text-foreground">
                              {formatFiat(valueLocal, currency)}
                            </div>
                            <div
                              className={cn(
                                'text-xs font-medium',
                                pnlPct >= 0 ? 'text-positive' : 'text-destructive'
                              )}
                            >
                              {formatPct(pnlPct)}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => onOpenTrade(pos.symbol, 'buy')}
                              className="h-8 rounded-full px-3.5 text-xs font-semibold"
                            >
                              Buy
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => onOpenTrade(pos.symbol, 'sell')}
                              className="h-8 rounded-full px-3.5 text-xs font-semibold"
                            >
                              Sell
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  <p className="text-pretty text-sm text-muted-foreground">
                    No practice slices yet. Pick one below to try a risk-free buy in{' '}
                    {currencyCfg.name}:
                  </p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                    {quickStartAssets.map((item) => (
                      <button
                        key={item.symbol}
                        type="button"
                        onClick={() => onOpenTrade(item.symbol, 'buy')}
                        className="flex h-12 cursor-pointer items-center justify-between rounded-2xl bg-secondary px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
                      >
                        <span className="flex items-center gap-2.5">
                          <AssetIcon asset={item} size={24} />
                          <span>Buy {item.name}</span>
                        </span>
                        <ArrowRight className="size-3.5 text-muted-foreground" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : !activeAddress ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <Card className="rounded-2xl border border-border bg-card shadow-none ring-0">
            <CardHeader>
              <CardTitle className="text-balance text-xl font-semibold tracking-tight">
                See your stocks, treasuries, gold, and crypto in {currencyCfg.name}
              </CardTitle>
              <CardDescription className="text-pretty text-xs leading-relaxed">
                Connect Phantom or Solflare to view all your Solana holdings, net profit, and 1-tap
                buy or sell buttons.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  type="button"
                  size="lg"
                  disabled={walletConnecting}
                  onClick={onConnectWallet}
                  className="h-11 rounded-full px-6 text-sm font-semibold"
                >
                  <Wallet className="size-4" />
                  {walletConnecting ? 'Connecting wallet...' : 'Connect Phantom or Solflare'}
                </Button>
              </div>

              <Separator />

              <form onSubmit={handleInspectSubmit} className="flex flex-col gap-2">
                <label
                  htmlFor="slice-inspect-wallet"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Or look up any public Solana wallet address
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="slice-inspect-wallet"
                      value={addressInput}
                      onChange={(e) => setAddressInput(e.target.value)}
                      placeholder="Paste a Solana wallet address"
                      className="h-10 rounded-full border-transparent bg-muted pl-10 font-mono text-xs shadow-none focus-visible:border-ring focus-visible:bg-background"
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="secondary"
                    disabled={balancesLoading || !addressInput.trim()}
                    className="h-10 rounded-full px-5 text-xs font-semibold"
                  >
                    {balancesLoading ? 'Loading...' : 'View wallet'}
                  </Button>
                </div>
              </form>

              {balancesError ? (
                <Alert variant="destructive" className="border-transparent bg-destructive-soft">
                  <AlertDescription className="text-xs">{balancesError}</AlertDescription>
                </Alert>
              ) : null}
            </CardContent>
          </Card>

          <Card className="rounded-2xl border border-border bg-card shadow-none ring-0">
            <CardHeader>
              <CardTitle className="text-balance text-base font-semibold tracking-tight">
                Popular starting slices
              </CardTitle>
              <CardDescription className="text-pretty text-xs">
                Check live multi-issuer prices across stocks, treasuries, gold, and crypto.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {quickStartAssets.map((item) => (
                <button
                  key={item.symbol}
                  type="button"
                  onClick={() => onOpenTrade(item.symbol, 'buy')}
                  className="flex cursor-pointer items-center justify-between rounded-2xl bg-secondary px-3.5 py-2.5 text-left transition-colors hover:bg-muted"
                >
                  <div className="flex items-center gap-2.5">
                    <AssetIcon asset={item} size={28} />
                    <div>
                      <div className="text-xs font-semibold text-foreground">{item.name}</div>
                      <div className="text-xs text-muted-foreground">{item.category}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right font-mono text-xs tabular-nums">
                      <div className="font-semibold text-foreground">
                        {formatFiat(item.priceUsd * fxRate, currency)}
                      </div>
                      <div
                        className={cn(
                          'text-xs font-medium',
                          item.change24hPct >= 0 ? 'text-positive' : 'text-destructive'
                        )}
                      >
                        {formatPct(item.change24hPct)}
                      </div>
                    </div>
                    <ArrowRight className="size-3.5 text-muted-foreground" />
                  </div>
                </button>
              ))}
            </CardContent>
          </Card>
        </div>
      ) : (
        <>
          <Card className="rounded-2xl border border-border bg-card shadow-none ring-0">
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Total wallet value
                  </CardTitle>
                  <span className="rounded-full bg-muted px-2.5 py-0.5 font-mono text-xs text-muted-foreground">
                    {shortenAddress(activeAddress)}
                  </span>
                  {!walletAddress && inspectedAddress ? (
                    <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                      Viewing public address
                    </span>
                  ) : null}
                </div>
                <div className="mt-2 font-mono text-4xl font-semibold tracking-tight tabular-nums text-foreground sm:text-[42px] sm:leading-none">
                  <NumberFlow
                    value={grandTotalLocal}
                    prefix={currencyCfg.symbol}
                    locales="en-US"
                    format={{
                      minimumFractionDigits: fiatDecimals,
                      maximumFractionDigits: fiatDecimals,
                    }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!walletAddress && inspectedAddress ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onClearInspected}
                    className="h-8 rounded-full text-xs text-muted-foreground hover:text-foreground"
                  >
                    Change address
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={balancesLoading}
                  onClick={onRefreshBalances}
                  className="h-8 gap-1.5 rounded-full px-3.5 text-xs font-semibold"
                >
                  <RefreshCw className={cn('size-3.5', balancesLoading && 'animate-spin')} />
                  Refresh
                </Button>
              </div>
            </CardHeader>

            <CardContent className="flex flex-col gap-4">
              <NumberFlowGroup>
                <div className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-3 sm:divide-x sm:divide-border">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-xs text-muted-foreground">
                      Stocks, Treasuries &amp; Gold
                    </span>
                    <span className="font-mono text-lg font-semibold tabular-nums text-foreground">
                      <NumberFlow
                        value={rwaTotalUsd * fxRate}
                        prefix={currencyCfg.symbol}
                        locales="en-US"
                        format={{
                          minimumFractionDigits: fiatDecimals,
                          maximumFractionDigits: fiatDecimals,
                        }}
                      />
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {rwaRealHoldings.length}{' '}
                      {rwaRealHoldings.length === 1 ? 'position' : 'positions'}
                    </span>
                  </div>

                  <div className="flex flex-col gap-0.5 sm:pl-5">
                    <span className="text-xs text-muted-foreground">Crypto &amp; Cash</span>
                    <span className="font-mono text-lg font-semibold tabular-nums text-foreground">
                      <NumberFlow
                        value={cryptoAndCashUsd * fxRate}
                        prefix={currencyCfg.symbol}
                        locales="en-US"
                        format={{
                          minimumFractionDigits: fiatDecimals,
                          maximumFractionDigits: fiatDecimals,
                        }}
                      />
                    </span>
                    <span className="font-mono text-xs tabular-nums text-muted-foreground">
                      ${usdcUsd.toFixed(2)} USDC, {(walletBalances?.solBalance ?? 0).toFixed(4)} SOL
                    </span>
                  </div>

                  <div className="flex flex-col gap-0.5 sm:pl-5">
                    <span className="text-xs text-muted-foreground">Network</span>
                    <span className="text-sm font-semibold text-foreground">Solana Mainnet</span>
                    <span className="text-xs text-muted-foreground">
                      Live balances and PnL via CoinGecko
                    </span>
                  </div>
                </div>
              </NumberFlowGroup>

              {balancesError ? (
                <Alert variant="destructive" className="border-transparent bg-destructive-soft">
                  <AlertDescription className="text-xs">{balancesError}</AlertDescription>
                </Alert>
              ) : null}
            </CardContent>
          </Card>

          <Card className="rounded-2xl border border-border bg-card shadow-none ring-0">
            <CardHeader>
              <CardTitle className="text-balance text-base font-semibold tracking-tight">
                Stocks, Treasuries, and Gold
              </CardTitle>
              <CardDescription className="text-pretty text-xs">
                Tap Buy or Sell on any holding with automatic Fair Price protection.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {rwaRealHoldings.length > 0 ? (
                <div className="flex flex-col divide-y divide-border">
                  {rwaRealHoldings.map((item) => (
                    <div
                      key={`${item.mint}-${item.symbol}`}
                      className="flex flex-wrap items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center gap-3">
                        <AssetIcon
                          asset={{
                            symbol: item.symbol,
                            name: item.name,
                            imageUrl: item.imageUrl ?? null,
                          }}
                          size={36}
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-foreground">
                              {item.name}
                            </span>
                            <span className="font-mono text-xs text-muted-foreground">
                              {item.symbol}
                            </span>
                          </div>
                          <div className="font-mono text-xs tabular-nums text-muted-foreground">
                            {formatShares(item.balance)} at{' '}
                            {formatFiat(item.priceUsd * fxRate, currency)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-sm font-semibold text-foreground">
                            {formatFiat(item.valueUsd * fxRate, currency)}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => onOpenTrade(item.symbol, 'buy')}
                            className="h-8 rounded-full px-3.5 text-xs font-semibold"
                          >
                            Buy
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => onOpenTrade(item.symbol, 'sell')}
                            className="h-8 rounded-full px-3.5 text-xs font-semibold"
                          >
                            Sell
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No tokenized stocks, treasuries, or gold in this wallet yet.
                </p>
              )}
            </CardContent>
          </Card>

          {cryptoRealHoldings.length > 0 ? (
            <Card className="rounded-2xl border border-border bg-card shadow-none ring-0">
              <CardHeader>
                <CardTitle className="text-balance text-base font-semibold tracking-tight">
                  Crypto already in this wallet
                </CardTitle>
                <CardDescription className="text-pretty text-xs">
                  You can hold these alongside your real-world assets or spend them directly to buy
                  stocks and gold.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col divide-y divide-border">
                  {cryptoRealHoldings.slice(0, 8).map((item) => (
                    <div
                      key={`${item.mint}-${item.symbol}`}
                      className="flex flex-wrap items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center gap-3">
                        <AssetIcon
                          asset={{
                            symbol: item.symbol,
                            name: item.name,
                            imageUrl: item.imageUrl ?? null,
                          }}
                          size={32}
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-foreground">
                              {item.name}
                            </span>
                            <span className="font-mono text-xs text-muted-foreground">
                              {item.symbol}
                            </span>
                          </div>
                          <div className="font-mono text-xs tabular-nums text-muted-foreground">
                            {formatShares(item.balance)} {item.symbol}
                          </div>
                        </div>
                      </div>

                      <div className="font-mono text-sm font-semibold tabular-nums text-foreground">
                        {formatFiat(item.valueUsd * fxRate, currency)}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ) : null}
        </>
      )}
    </section>
  );
}
