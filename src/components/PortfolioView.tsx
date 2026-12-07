'use client';

import { useMemo, useState } from 'react';
import NumberFlow, { NumberFlowGroup } from '@number-flow/react';
import { cn } from 'cn';
import { ArrowRight, RefreshCw, Search, Wallet } from 'lucide-react';
import { CURRENCIES, CurrencyCode } from '@/lib/assets';
import { LiveAssetQuote } from '@/lib/coingecko';
import { formatFiat, formatPct, formatShares } from '@/lib/math/format';
import { shortenAddress } from '@/lib/wallet';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { AssetSquircleLogo } from './AssetStrip';
import { WalletBalances } from './TopBar';

interface PortfolioViewProps {
  assets: LiveAssetQuote[];
  solUsd: number;
  currency: CurrencyCode;
  fxRate: number;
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
  onOpenTrade: (symbol: string, side: 'buy' | 'sell') => void;
}

export default function PortfolioView({
  assets,
  solUsd,
  currency,
  fxRate,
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
  const currencyCfg = CURRENCIES[currency];
  const fiatDecimals = currency === 'JPY' ? 0 : 2;
  const activeAddress = walletAddress || inspectedAddress;

  const enrichedHoldings = useMemo(() => {
    if (!walletBalances) return [];
    return walletBalances.holdings
      .map((h) => {
        const asset = assets.find((a) => a.symbol === h.symbol);
        const priceUsd = asset?.priceUsd ?? 0;
        const valueUsd = h.balance * priceUsd;
        const valueLocal = valueUsd * fxRate;
        return {
          ...h,
          asset,
          priceUsd,
          priceLocal: priceUsd * fxRate,
          valueUsd,
          valueLocal,
          change24hPct: asset?.change24hPct ?? 0,
        };
      })
      .sort((a, b) => b.valueUsd - a.valueUsd);
  }, [walletBalances, assets, fxRate]);

  const stocksTotalUsd = useMemo(
    () => enrichedHoldings.reduce((acc, item) => acc + item.valueUsd, 0),
    [enrichedHoldings]
  );
  const usdcUsd = walletBalances?.usdcBalance ?? 0;
  const solValueUsd = (walletBalances?.solBalance ?? 0) * (solUsd > 0 ? solUsd : 100);
  const cashTotalUsd = usdcUsd + solValueUsd;
  const grandTotalLocal = (stocksTotalUsd + cashTotalUsd) * fxRate;
  const stocksTotalLocal = stocksTotalUsd * fxRate;
  const cashTotalLocal = cashTotalUsd * fxRate;

  const quickStartSymbols = ['NVDAx', 'AAPLx', 'SPYx', 'GLDx'];
  const quickStartAssets = quickStartSymbols
    .map((sym) => assets.find((a) => a.symbol === sym))
    .filter((a): a is LiveAssetQuote => Boolean(a));

  function handleInspectSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = addressInput.trim();
    if (!cleaned) return;
    onInspectAddress(cleaned);
  }

  return (
    <section aria-label="My portfolio" className="flex flex-col gap-6">
      {!activeAddress ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-xl font-bold tracking-[-0.025em]">
                Track your tokenized stocks and gold in {currencyCfg.name}
              </CardTitle>
              <CardDescription className="text-xs leading-relaxed">
                Connect Phantom or Solflare to see your live Solana holdings (NVDAx, AAPLx, TSLAx,
                SPYx, QQQx, GOOGLx, SPCXx, GLDx), cash balances, and 1-tap buy or sell buttons.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  type="button"
                  size="lg"
                  disabled={walletConnecting}
                  onClick={onConnectWallet}
                  className="h-11 rounded-xl px-5 text-sm font-bold"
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
                  Or view any public Solana wallet address
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="slice-inspect-wallet"
                      value={addressInput}
                      onChange={(e) => setAddressInput(e.target.value)}
                      placeholder="Paste a Solana wallet address"
                      className="h-10 bg-background pl-9 font-mono text-xs"
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="outline"
                    disabled={balancesLoading || !addressInput.trim()}
                    className="h-10 px-4 text-xs font-semibold"
                  >
                    {balancesLoading ? 'Loading...' : 'View holdings'}
                  </Button>
                </div>
              </form>

              {balancesError ? (
                <Alert variant="destructive" className="border-destructive/30 bg-destructive/[0.07]">
                  <AlertDescription className="text-xs">{balancesError}</AlertDescription>
                </Alert>
              ) : null}
            </CardContent>
          </Card>

          <Card className="border-border bg-card/80">
            <CardHeader>
              <CardTitle className="text-base font-bold tracking-[-0.02em]">
                Popular starting slices
              </CardTitle>
              <CardDescription className="text-xs">
                Jump straight into a live Fair Price Check for any supported stock or gold.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {quickStartAssets.map((item) => (
                <button
                  key={item.symbol}
                  type="button"
                  onClick={() => onOpenTrade(item.symbol, 'buy')}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-background/70 px-3.5 py-2.5 text-left transition-colors hover:border-primary/60 hover:bg-secondary/60"
                >
                  <div className="flex items-center gap-2.5">
                    <AssetSquircleLogo asset={item} size={28} />
                    <div>
                      <div className="text-xs font-semibold text-foreground">{item.name}</div>
                      <div className="font-mono text-[10px] text-muted-foreground">
                        {item.symbol}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right font-mono text-xs tabular-nums">
                      <div className="font-semibold text-foreground">
                        {formatFiat(item.priceUsd * fxRate, currency)}
                      </div>
                      <div
                        className={cn(
                          'text-[10px] font-semibold',
                          item.change24hPct >= 0 ? 'text-primary' : 'text-destructive'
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
          <Card className="border-border bg-card">
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Total portfolio value
                  </CardTitle>
                  <span className="rounded-md border border-border bg-background px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                    {shortenAddress(activeAddress)}
                  </span>
                  {!walletAddress && inspectedAddress ? (
                    <span className="rounded-md border border-border bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      Viewing address
                    </span>
                  ) : null}
                </div>
                <div className="mt-2 font-mono text-4xl font-bold tracking-[-0.03em] tabular-nums text-foreground sm:text-[44px] sm:leading-none">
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
                    className="h-8 text-xs text-muted-foreground hover:text-foreground"
                  >
                    Change address
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={balancesLoading}
                  onClick={onRefreshBalances}
                  className="h-8 gap-1.5 text-xs font-semibold"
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
                    <span className="text-xs text-muted-foreground">Stocks and Gold</span>
                    <span className="font-mono text-lg font-bold tabular-nums text-foreground">
                      <NumberFlow
                        value={stocksTotalLocal}
                        prefix={currencyCfg.symbol}
                        locales="en-US"
                        format={{
                          minimumFractionDigits: fiatDecimals,
                          maximumFractionDigits: fiatDecimals,
                        }}
                      />
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {enrichedHoldings.length}{' '}
                      {enrichedHoldings.length === 1 ? 'position' : 'positions'}
                    </span>
                  </div>

                  <div className="flex flex-col gap-0.5 sm:pl-5">
                    <span className="text-xs text-muted-foreground">Cash ready to invest</span>
                    <span className="font-mono text-lg font-bold tabular-nums text-foreground">
                      <NumberFlow
                        value={cashTotalLocal}
                        prefix={currencyCfg.symbol}
                        locales="en-US"
                        format={{
                          minimumFractionDigits: fiatDecimals,
                          maximumFractionDigits: fiatDecimals,
                        }}
                      />
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                      {usdcUsd.toFixed(2)} USDC, {(walletBalances?.solBalance ?? 0).toFixed(4)} SOL
                    </span>
                  </div>

                  <div className="flex flex-col gap-0.5 sm:pl-5">
                    <span className="text-xs text-muted-foreground">Wallet network</span>
                    <span className="text-sm font-semibold text-foreground">Solana Mainnet</span>
                    <span className="text-[11px] text-muted-foreground">
                      SPL and Token-2022 balances live
                    </span>
                  </div>
                </div>
              </NumberFlowGroup>

              {balancesError ? (
                <Alert variant="destructive" className="border-destructive/30 bg-destructive/[0.07]">
                  <AlertDescription className="text-xs">{balancesError}</AlertDescription>
                </Alert>
              ) : null}
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-bold tracking-[-0.02em]">
                Your stock and gold holdings
              </CardTitle>
              <CardDescription className="text-xs">
                Tap Buy or Sell on any position to route directly through Jupiter with Fair Price
                protection.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {enrichedHoldings.length > 0 ? (
                <div className="flex flex-col divide-y divide-border">
                  {enrichedHoldings.map((item) => (
                    <div
                      key={item.symbol}
                      className="flex flex-wrap items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-center gap-3">
                        {item.asset ? <AssetSquircleLogo asset={item.asset} size={36} /> : null}
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-foreground">{item.name}</span>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {item.symbol}
                            </span>
                          </div>
                          <div className="font-mono text-xs tabular-nums text-muted-foreground">
                            {formatShares(item.balance)} shares at{' '}
                            {formatFiat(item.priceLocal, currency)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-sm font-bold text-foreground">
                            {formatFiat(item.valueLocal, currency)}
                          </div>
                          <div
                            className={cn(
                              'text-xs font-semibold',
                              item.change24hPct >= 0 ? 'text-primary' : 'text-destructive'
                            )}
                          >
                            {formatPct(item.change24hPct)} today
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => onOpenTrade(item.symbol, 'buy')}
                            className="h-8 px-3 text-xs font-semibold"
                          >
                            Buy
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => onOpenTrade(item.symbol, 'sell')}
                            className="h-8 px-3 text-xs font-semibold"
                          >
                            Sell
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col gap-4 rounded-xl border border-border bg-background/70 p-5">
                  <div>
                    <div className="text-sm font-semibold text-foreground">
                      No tokenized stocks or gold in this wallet yet
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Start with any fractional amount in {currencyCfg.name} using USDC or SOL.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {quickStartAssets.map((item) => (
                      <Button
                        key={item.symbol}
                        type="button"
                        variant="outline"
                        onClick={() => onOpenTrade(item.symbol, 'buy')}
                        className="h-10 justify-between rounded-xl border-border bg-card px-3 text-xs font-semibold hover:border-primary/60"
                      >
                        <span className="flex items-center gap-2">
                          <AssetSquircleLogo asset={item} size={20} />
                          <span>Buy {item.name}</span>
                        </span>
                        <ArrowRight className="size-3.5 text-muted-foreground" />
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </section>
  );
}
