'use client';

import { useCallback, useEffect, useState } from 'react';
import { Wallet } from 'lucide-react';
import { CURRENCIES, CurrencyCode } from '@/lib/assets';
import { AssetsSnapshot } from '@/lib/coingecko';
import { DcaWindowDays } from '@/lib/math/dca';
import { detectSolanaProvider } from '@/lib/wallet';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import AssetStrip from './AssetStrip';
import FairPriceCard, { QuoteApiResponse } from './FairPriceCard';
import TimeMachineCard from './TimeMachineCard';
import TopBar, { WalletBalances } from './TopBar';

interface SliceAppProps {
  initialSnapshot: AssetsSnapshot;
}

export default function SliceApp({ initialSnapshot }: SliceAppProps) {
  const [snapshot, setSnapshot] = useState<AssetsSnapshot>(initialSnapshot);
  const [selectedSymbol, setSelectedSymbol] = useState<string>('NVDAx');
  const [currency, setCurrency] = useState<CurrencyCode>('PHP');
  const [amountText, setAmountText] = useState<string>(String(CURRENCIES.PHP.defaultAmount));
  const [payWith, setPayWith] = useState<'USDC' | 'SOL'>('USDC');

  const [quoteState, setQuoteState] = useState<{
    key: string;
    data: QuoteApiResponse | null;
    error: string | null;
  }>({ key: '', data: null, error: null });

  const [windowDays, setWindowDays] = useState<DcaWindowDays>(365);
  const [weeklyAmountLocal, setWeeklyAmountLocal] = useState<number>(
    CURRENCIES.PHP.weeklySlider.defaultValue
  );
  const [historyByCoin, setHistoryByCoin] = useState<Record<string, Array<[number, number]>>>({});
  const [historyErrorByCoin, setHistoryErrorByCoin] = useState<Record<string, string>>({});

  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [walletBalances, setWalletBalances] = useState<WalletBalances | null>(null);
  const [walletConnecting, setWalletConnecting] = useState<boolean>(false);
  const [walletNotice, setWalletNotice] = useState<string | null>(null);

  const selectedAsset =
    snapshot.assets.find((a) => a.symbol === selectedSymbol) ?? snapshot.assets[0];
  const fxRate = snapshot.fxRates[currency] || 1;

  const parsedAmount = Number(amountText.replace(/,/g, ''));
  const hasValidAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const quoteKey = hasValidAmount
    ? `${selectedAsset.symbol}:${parsedAmount}:${currency}:${payWith}`
    : '';

  const isQuoteMatchingContext =
    quoteState.data !== null &&
    quoteState.data.symbol === selectedAsset.symbol &&
    quoteState.data.currency === currency &&
    quoteState.data.payWith === payWith;
  const quote = hasValidAmount && isQuoteMatchingContext ? quoteState.data : null;
  const quoteError = hasValidAmount && quoteState.key === quoteKey ? quoteState.error : null;
  const quoteLoading = hasValidAmount && quoteState.key !== quoteKey;

  const coinId = selectedAsset.coingeckoId;
  const historyPrices = historyByCoin[coinId] ?? [];
  const historyError = historyErrorByCoin[coinId] ?? null;
  const historyLoading = !(coinId in historyByCoin) && !historyError;

  // Background refresh of asset prices and market clock every 60s
  useEffect(() => {
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch('/api/assets');
        if (!res.ok) return;
        const fresh = (await res.json()) as AssetsSnapshot;
        if (Array.isArray(fresh.assets) && fresh.assets.length > 0) {
          setSnapshot(fresh);
        }
      } catch {
        // Keep last live snapshot on transient hiccup
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const handleCurrencyChange = useCallback((nextCurrency: CurrencyCode) => {
    setCurrency(nextCurrency);
    setAmountText(String(CURRENCIES[nextCurrency].defaultAmount));
    setWeeklyAmountLocal(CURRENCIES[nextCurrency].weeklySlider.defaultValue);
  }, []);

  // Debounced Fair Price Shield quote fetch with AbortController
  useEffect(() => {
    if (!hasValidAmount || !quoteKey) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          symbol: selectedAsset.symbol,
          amountLocal: String(parsedAmount),
          currency,
          payWith,
        });
        const res = await fetch(`/api/quote?${params.toString()}`, {
          signal: controller.signal,
        });
        const data = (await res.json()) as QuoteApiResponse & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Could not load Fair Price quote.');
        }
        setQuoteState({ key: quoteKey, data, error: null });
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setQuoteState((prev) => ({
          key: quoteKey,
          data: prev.data,
          error: err instanceof Error ? err.message : 'Unable to check Fair Price right now.',
        }));
      }
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [hasValidAmount, quoteKey, selectedAsset.symbol, parsedAmount, currency, payWith]);

  // Fetch 365-day real history for selected asset once per coinId
  useEffect(() => {
    if (coinId in historyByCoin) return;

    const controller = new AbortController();
    fetch(`/api/history?id=${encodeURIComponent(coinId)}`, { signal: controller.signal })
      .then(async (res) => {
        const data = (await res.json()) as {
          prices?: Array<[number, number]>;
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || 'Unable to load price history.');
        const rows = Array.isArray(data.prices) ? data.prices : [];
        setHistoryByCoin((prev) => ({ ...prev, [coinId]: rows }));
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setHistoryErrorByCoin((prev) => ({
          ...prev,
          [coinId]: err instanceof Error ? err.message : 'Unable to load price history.',
        }));
      });

    return () => controller.abort();
  }, [coinId, historyByCoin]);

  const fetchWalletBalances = useCallback(async (address: string) => {
    try {
      const res = await fetch('/api/solana/balance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as WalletBalances;
      setWalletBalances(data);
    } catch {
      // Non-fatal
    }
  }, []);

  const handleWalletConnect = useCallback(async () => {
    setWalletNotice(null);
    const detected = detectSolanaProvider();
    if (!detected) {
      setWalletNotice(
        'No Phantom or Solflare browser extension detected. You can still check fair prices, simulate mainnet routes, and generate Solana Pay QR codes.'
      );
      return;
    }

    setWalletConnecting(true);
    try {
      const resp = await detected.provider.connect();
      const pubkey = resp?.publicKey?.toBase58() || detected.provider.publicKey?.toBase58();
      if (pubkey) {
        setWalletAddress(pubkey);
        void fetchWalletBalances(pubkey);
      }
    } catch {
      setWalletNotice('Wallet connection was cancelled.');
    } finally {
      setWalletConnecting(false);
    }
  }, [fetchWalletBalances]);

  const handleWalletDisconnect = useCallback(async () => {
    const detected = detectSolanaProvider();
    try {
      await detected?.provider.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    setWalletAddress(null);
    setWalletBalances(null);
    setWalletNotice(null);
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar
        currency={currency}
        onCurrencyChange={handleCurrencyChange}
        walletAddress={walletAddress}
        walletBalances={walletBalances}
        walletConnecting={walletConnecting}
        onWalletClick={handleWalletConnect}
        onWalletDisconnect={handleWalletDisconnect}
      />

      <main className="mx-auto flex max-w-[1200px] flex-col gap-5 px-4 pt-4 pb-16 sm:px-6 sm:pt-5">
        {walletNotice ? (
          <Alert className="border-border bg-card">
            <Wallet className="size-4 text-muted-foreground" />
            <AlertTitle className="text-xs font-semibold">Solana wallet optional</AlertTitle>
            <AlertDescription className="text-xs">{walletNotice}</AlertDescription>
            <AlertAction>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setWalletNotice(null)}
              >
                Dismiss
              </Button>
            </AlertAction>
          </Alert>
        ) : null}

        <AssetStrip
          assets={snapshot.assets}
          selectedSymbol={selectedAsset.symbol}
          currency={currency}
          fxRate={fxRate}
          onSelect={setSelectedSymbol}
        />

        {/* Robinhood x OKX Asymmetric 2-Column Workspace (Buy ticket first on mobile, right column on desktop) */}
        <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-[1.15fr_0.85fr] lg:gap-10">
          <div className="order-2 lg:order-1">
            <TimeMachineCard
              asset={selectedAsset}
              marketHours={snapshot.marketHours}
              currency={currency}
              fxRate={fxRate}
              weeklyAmountLocal={weeklyAmountLocal}
              onWeeklyAmountChange={setWeeklyAmountLocal}
              windowDays={windowDays}
              onWindowDaysChange={setWindowDays}
              prices={historyPrices}
              loading={historyLoading}
              error={historyError}
            />
          </div>

          <div className="order-1 lg:order-2">
            <FairPriceCard
              asset={selectedAsset}
              currency={currency}
              amountText={amountText}
              onAmountTextChange={setAmountText}
              payWith={payWith}
              onPayWithChange={setPayWith}
              quote={quote}
              quoteLoading={quoteLoading}
              quoteError={quoteError}
              walletAddress={walletAddress}
            />
          </div>
        </div>

        <Separator />

        <footer className="text-center text-xs text-muted-foreground">
          Prices and market history by CoinGecko API · Routes verified on Solana via Jupiter ·
          Informational preview only, not financial advice.
        </footer>
      </main>
    </div>
  );
}
