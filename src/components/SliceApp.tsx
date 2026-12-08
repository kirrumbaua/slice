'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Wallet } from 'lucide-react';
import { CURRENCIES, CurrencyCode, ExplorerGroupId, SOL_MINT } from '@/lib/assets';
import { AssetsSnapshot, LiveAssetQuote, SearchTokenItem } from '@/lib/coingecko';
import { DcaWindowDays } from '@/lib/math/dca';
import { TradeSide } from '@/lib/math/fairPrice';
import {
  createInitialPracticeAccount,
  executePracticeBuy,
  executePracticeSell,
  PRACTICE_STORAGE_KEY,
  PracticeAccount,
  PracticeTradeRecord,
} from '@/lib/math/practice';
import { detectSolanaProvider } from '@/lib/wallet';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import AssetHeader, { SafetyApiResponse } from './AssetHeader';
import AssetStrip from './AssetStrip';
import FairPriceCard, { QuoteApiResponse } from './FairPriceCard';
import PortfolioView from './PortfolioView';
import TimeMachineCard from './TimeMachineCard';
import TopBar, { AccountMode, SliceViewTab, WalletBalances } from './TopBar';

interface SliceAppProps {
  initialSnapshot: AssetsSnapshot;
}

export default function SliceApp({ initialSnapshot }: SliceAppProps) {
  const [snapshot, setSnapshot] = useState<AssetsSnapshot>(initialSnapshot);
  const [activeView, setActiveView] = useState<SliceViewTab>('trade');
  const [accountMode, setAccountMode] = useState<AccountMode>('practice');
  const [activeGroup, setActiveGroup] = useState<ExplorerGroupId>('stocks');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('NVDAx');
  const [customAsset, setCustomAsset] = useState<LiveAssetQuote | null>(null);
  const [tradeSide, setTradeSide] = useState<TradeSide>('buy');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [amountText, setAmountText] = useState<string>(String(CURRENCIES.USD.defaultAmount));
  const [sharesText, setSharesText] = useState<string>('0.5');
  const [payWith, setPayWith] = useState<string>('USDC');

  const [practiceAccount, setPracticeAccount] = useState<PracticeAccount>(() =>
    createInitialPracticeAccount()
  );

  const [quoteState, setQuoteState] = useState<{
    key: string;
    data: QuoteApiResponse | null;
    error: string | null;
  }>({ key: '', data: null, error: null });

  const [safetyByMint, setSafetyByMint] = useState<Record<string, SafetyApiResponse>>({});
  const [safetyLoadingMint, setSafetyLoadingMint] = useState<string | null>(null);

  const [windowDays, setWindowDays] = useState<DcaWindowDays>(365);
  const [weeklyAmountLocal, setWeeklyAmountLocal] = useState<number>(
    CURRENCIES.USD.weeklySlider.defaultValue
  );
  const [historyByKey, setHistoryByKey] = useState<Record<string, Array<[number, number]>>>({});
  const [historyErrorByKey, setHistoryErrorByKey] = useState<Record<string, string>>({});

  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [inspectedAddress, setInspectedAddress] = useState<string | null>(null);
  const [walletBalances, setWalletBalances] = useState<WalletBalances | null>(null);
  const [balancesLoading, setBalancesLoading] = useState<boolean>(false);
  const [balancesError, setBalancesError] = useState<string | null>(null);
  const [walletConnecting, setWalletConnecting] = useState<boolean>(false);
  const [walletNotice, setWalletNotice] = useState<string | null>(null);

  // Hydrate persisted practice account safely on client mount
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PRACTICE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as PracticeAccount;
        if (parsed && typeof parsed.cashUsd === 'number' && Array.isArray(parsed.positions)) {
          setPracticeAccount(parsed);
        }
      }
    } catch {
      // Ignore storage errors in private browsing
    }
  }, []);

  const persistPractice = useCallback((next: PracticeAccount) => {
    setPracticeAccount(next);
    try {
      window.localStorage.setItem(PRACTICE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const selectedAsset: LiveAssetQuote = useMemo(() => {
    if (customAsset) return customAsset;
    return snapshot.assets.find((a) => a.symbol === selectedSymbol) ?? snapshot.assets[0];
  }, [customAsset, snapshot.assets, selectedSymbol]);

  const fxRate = snapshot.fxRates[currency] || 1;
  const walletPayOptions = useMemo(
    () => walletBalances?.payOptions ?? [],
    [walletBalances]
  );
  const customPayToken = useMemo(() => {
    if (payWith === 'USDC' || payWith === 'SOL') return null;
    return walletPayOptions.find((opt) => opt.symbol === payWith) ?? null;
  }, [payWith, walletPayOptions]);

  const parsedAmount = Number(amountText.replace(/,/g, ''));
  const parsedShares = Number(sharesText.replace(/,/g, ''));
  const hasValidInput =
    tradeSide === 'sell'
      ? Number.isFinite(parsedShares) && parsedShares > 0
      : Number.isFinite(parsedAmount) && parsedAmount > 0;

  const effectivePayWith =
    selectedAsset.mint === SOL_MINT && payWith === 'SOL' ? 'USDC' : payWith;

  const quoteKey = hasValidInput
    ? `${tradeSide}:${selectedAsset.mint}:${selectedAsset.symbol}:${
        tradeSide === 'sell' ? parsedShares : parsedAmount
      }:${currency}:${effectivePayWith}`
    : '';

  const isQuoteMatchingContext =
    quoteState.data !== null &&
    quoteState.data.side === tradeSide &&
    quoteState.data.currency === currency &&
    (quoteState.data.symbol === selectedAsset.symbol ||
      quoteState.data.mint === selectedAsset.mint ||
      quoteState.data.issuerMatch?.rwaId === selectedAsset.rwaId);

  const quote = hasValidInput && isQuoteMatchingContext ? quoteState.data : null;
  const quoteError = hasValidInput && quoteState.key === quoteKey ? quoteState.error : null;
  const quoteLoading = hasValidInput && quoteState.key !== quoteKey;

  const historyKey = selectedAsset.coingeckoId || selectedAsset.mint;
  const historyPrices = historyByKey[historyKey] ?? [];
  const historyError = historyErrorByKey[historyKey] ?? null;
  const historyLoading = !(historyKey in historyByKey) && !historyError;

  // Refresh live asset snapshot every 60s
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
        // Keep last snapshot
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const handleCurrencyChange = useCallback((nextCurrency: CurrencyCode) => {
    setCurrency(nextCurrency);
    setAmountText(String(CURRENCIES[nextCurrency].defaultAmount));
    setWeeklyAmountLocal(CURRENCIES[nextCurrency].weeklySlider.defaultValue);
  }, []);

  const handleGroupChange = useCallback(
    (nextGroup: ExplorerGroupId) => {
      setActiveGroup(nextGroup);
      setCustomAsset(null);
      const firstInGroup = snapshot.assets.find(
        (a) => a.explorerGroup === nextGroup && a.featuredInGroup
      );
      if (firstInGroup) {
        setSelectedSymbol(firstInGroup.symbol);
      }
    },
    [snapshot.assets]
  );

  const handleSelectCurated = useCallback(
    (symbol: string) => {
      const found = snapshot.assets.find((a) => a.symbol === symbol);
      setCustomAsset(null);
      setSelectedSymbol(symbol);
      if (found) {
        setActiveGroup(found.explorerGroup);
      }
    },
    [snapshot.assets]
  );

  const handleSelectSearchedToken = useCallback((item: SearchTokenItem) => {
    setCustomAsset({
      symbol: item.symbol,
      name: item.name,
      coingeckoId: item.coingeckoId || '',
      rwaId: item.rwaId,
      mint: item.mint,
      decimals: item.decimals,
      tokenProgram: 'spl',
      category: item.isRegulatedAsset ? 'Tech' : 'Crypto',
      explorerGroup: 'crypto',
      featuredInGroup: false,
      isRegulatedAsset: item.isRegulatedAsset,
      unitLabel: item.unitLabel,
      shortDesc: item.isRegulatedAsset
        ? 'Tokenized real-world asset on Solana'
        : 'Live Solana coin checked via CoinGecko',
      accentHex: '#334155',
      priceUsd: item.priceUsd,
      change24hPct: item.change24hPct,
      volume24hUsd: item.volume24hUsd,
      imageUrl: item.imageUrl,
      isCustomSearch: true,
    });
  }, []);

  // Debounced Fair Price + Multi-Issuer quote fetch
  useEffect(() => {
    if (!hasValidInput || !quoteKey) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          side: tradeSide,
          currency,
          payWith: effectivePayWith,
        });
        if (selectedAsset.isCustomSearch) {
          params.set('mint', selectedAsset.mint);
          params.set('symbol', selectedAsset.symbol);
          params.set('name', selectedAsset.name);
          params.set('decimals', String(selectedAsset.decimals));
        } else {
          params.set('symbol', selectedAsset.symbol);
        }

        if (customPayToken) {
          params.set('payMint', customPayToken.mint);
          params.set('payDecimals', String(customPayToken.decimals));
          params.set('payPriceUsd', String(customPayToken.priceUsd));
        }

        if (tradeSide === 'sell') {
          params.set('shares', String(parsedShares));
        } else {
          params.set('amountLocal', String(parsedAmount));
        }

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
  }, [
    hasValidInput,
    quoteKey,
    tradeSide,
    selectedAsset,
    parsedAmount,
    parsedShares,
    currency,
    effectivePayWith,
    customPayToken,
  ]);

  // Fetch plain-English Safety Check for non-multi-issuer assets (Crypto, Treasuries, searched coins)
  useEffect(() => {
    if (selectedAsset.rwaId) return;
    const mint = selectedAsset.mint;
    if (!mint || safetyByMint[mint]) return;

    const controller = new AbortController();
    setSafetyLoadingMint(mint);
    const amountUsd =
      hasValidInput && fxRate > 0 ? Math.max(10, parsedAmount / fxRate) : 50;

    fetch(
      `/api/token-check?mint=${encodeURIComponent(mint)}&amountUsd=${amountUsd.toFixed(
        2
      )}&regulated=${selectedAsset.isRegulatedAsset ? 'true' : 'false'}`,
      { signal: controller.signal }
    )
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as SafetyApiResponse;
        setSafetyByMint((prev) => ({ ...prev, [mint]: data }));
      })
      .catch(() => {
        // Non-blocking
      })
      .finally(() => {
        setSafetyLoadingMint((curr) => (curr === mint ? null : curr));
      });

    return () => controller.abort();
  }, [selectedAsset, safetyByMint, hasValidInput, parsedAmount, fxRate]);

  // Fetch 365-day real history once per asset key (supports CoinGecko ID or Onchain Mint OHLCV)
  useEffect(() => {
    if (!historyKey || historyKey in historyByKey || historyKey in historyErrorByKey) return;

    const controller = new AbortController();
    const params = new URLSearchParams();
    if (selectedAsset.coingeckoId) params.set('id', selectedAsset.coingeckoId);
    if (selectedAsset.mint) params.set('mint', selectedAsset.mint);

    fetch(`/api/history?${params.toString()}`, { signal: controller.signal })
      .then(async (res) => {
        const data = (await res.json()) as {
          prices?: Array<[number, number]>;
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || 'Unable to load price history.');
        const rows = Array.isArray(data.prices) ? data.prices : [];
        setHistoryByKey((prev) => ({ ...prev, [historyKey]: rows }));
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setHistoryErrorByKey((prev) => ({
          ...prev,
          [historyKey]: err instanceof Error ? err.message : 'Unable to load price history.',
        }));
      });

    return () => controller.abort();
  }, [historyKey, historyByKey, historyErrorByKey, selectedAsset.coingeckoId, selectedAsset.mint]);

  const handleRetryHistory = useCallback(() => {
    setHistoryErrorByKey((prev) => {
      const next = { ...prev };
      delete next[historyKey];
      return next;
    });
  }, [historyKey]);

  const fetchWalletBalances = useCallback(async (address: string) => {
    setBalancesLoading(true);
    setBalancesError(null);
    try {
      const res = await fetch('/api/solana/balance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address }),
      });
      const data = (await res.json()) as WalletBalances & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to load Solana wallet balances right now.');
      }
      setWalletBalances(data);
      return true;
    } catch (err) {
      setBalancesError(
        err instanceof Error ? err.message : 'Unable to load Solana wallet balances right now.'
      );
      return false;
    } finally {
      setBalancesLoading(false);
    }
  }, []);

  const handleWalletConnect = useCallback(async () => {
    setWalletNotice(null);
    const detected = detectSolanaProvider();
    if (!detected) {
      setWalletNotice(
        'No Phantom or Solflare wallet extension found in this browser. You can use the free $1,000 Practice account right now, or look up any public wallet address in My Money.'
      );
      return;
    }

    setWalletConnecting(true);
    try {
      const resp = await detected.provider.connect();
      const pubkey = resp?.publicKey?.toBase58() || detected.provider.publicKey?.toBase58();
      if (pubkey) {
        setWalletAddress(pubkey);
        setInspectedAddress(null);
        setAccountMode('wallet');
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
    setInspectedAddress(null);
    setWalletBalances(null);
    setBalancesError(null);
    setWalletNotice(null);
    setPayWith('USDC');
  }, []);

  const handleInspectAddress = useCallback(
    async (address: string) => {
      const ok = await fetchWalletBalances(address);
      if (ok) {
        setInspectedAddress(address);
      }
    },
    [fetchWalletBalances]
  );

  const handleRefreshBalances = useCallback(() => {
    const target = walletAddress || inspectedAddress;
    if (target) {
      void fetchWalletBalances(target);
    }
  }, [walletAddress, inspectedAddress, fetchWalletBalances]);

  const handleExecutePracticeTrade = useCallback(
    (params: {
      side: TradeSide;
      spendUsd: number;
      unitsToSell: number;
      executionPriceUsd: number;
      savedUsd: number;
      mint: string;
      symbol: string;
      issuerLabel?: string;
    }): { ok: boolean; trade?: PracticeTradeRecord; error?: string } => {
      if (params.side === 'buy') {
        const res = executePracticeBuy(practiceAccount, {
          symbol: params.symbol,
          name: selectedAsset.name,
          mint: params.mint,
          category: selectedAsset.category,
          spendUsd: params.spendUsd,
          executionPriceUsd: params.executionPriceUsd,
          savedUsd: params.savedUsd,
          issuerLabel: params.issuerLabel,
        });
        if (res.ok) persistPractice(res.account);
        return { ok: res.ok, trade: res.trade, error: res.error };
      }

      const sellMint =
        practiceAccount.positions.find(
          (p) => p.mint === params.mint || p.mint === selectedAsset.mint || p.symbol === selectedAsset.symbol
        )?.mint || params.mint;

      const res = executePracticeSell(practiceAccount, {
        mint: sellMint,
        unitsToSell: params.unitsToSell,
        executionPriceUsd: params.executionPriceUsd,
        savedUsd: params.savedUsd,
      });
      if (res.ok) persistPractice(res.account);
      return { ok: res.ok, trade: res.trade, error: res.error };
    },
    [practiceAccount, selectedAsset, persistPractice]
  );

  const handleResetPractice = useCallback(() => {
    persistPractice(createInitialPracticeAccount());
  }, [persistPractice]);

  const handleOpenTradeFromPortfolio = useCallback(
    (symbol: string, nextSide: TradeSide) => {
      const curated = snapshot.assets.find((a) => a.symbol === symbol);
      if (curated) {
        setCustomAsset(null);
        setSelectedSymbol(curated.symbol);
        setActiveGroup(curated.explorerGroup);
      }
      setTradeSide(nextSide);
      if (nextSide === 'sell') {
        if (accountMode === 'practice') {
          const held = practiceAccount.positions.find((p) => p.symbol === symbol);
          if (held && held.units > 0) {
            setSharesText(String(Number(held.units.toFixed(6))));
          }
        } else {
          const held = walletBalances?.holdings.find((h) => h.symbol === symbol);
          if (held && held.balance > 0) {
            setSharesText(String(Number(held.balance.toFixed(6))));
          }
        }
      }
      setActiveView('trade');
    },
    [snapshot.assets, accountMode, practiceAccount.positions, walletBalances]
  );

  const handleSwapConfirmed = useCallback(() => {
    const target = walletAddress || inspectedAddress;
    if (target) {
      void fetchWalletBalances(target);
      window.setTimeout(() => {
        void fetchWalletBalances(target);
      }, 2500);
    }
  }, [walletAddress, inspectedAddress, fetchWalletBalances]);

  const holdingsCount =
    accountMode === 'practice'
      ? practiceAccount.positions.length
      : (walletBalances?.rwaHoldings?.length ?? walletBalances?.holdings.length ?? 0);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <TopBar
        activeView={activeView}
        onSelectView={setActiveView}
        accountMode={accountMode}
        onAccountModeChange={setAccountMode}
        holdingsCount={holdingsCount}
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
            <AlertTitle className="text-xs font-semibold">Solana wallet</AlertTitle>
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

        {activeView === 'portfolio' ? (
          <PortfolioView
            assets={snapshot.assets}
            solUsd={snapshot.solUsd}
            currency={currency}
            fxRate={fxRate}
            accountMode={accountMode}
            onAccountModeChange={setAccountMode}
            practiceAccount={practiceAccount}
            onResetPractice={handleResetPractice}
            walletAddress={walletAddress}
            inspectedAddress={inspectedAddress}
            walletBalances={walletBalances}
            balancesLoading={balancesLoading}
            balancesError={balancesError}
            walletConnecting={walletConnecting}
            onConnectWallet={handleWalletConnect}
            onInspectAddress={handleInspectAddress}
            onClearInspected={() => {
              setInspectedAddress(null);
              setWalletBalances(null);
              setBalancesError(null);
            }}
            onRefreshBalances={handleRefreshBalances}
            onOpenTrade={handleOpenTradeFromPortfolio}
          />
        ) : (
          <>
            <AssetStrip
              assets={snapshot.assets}
              selectedAsset={selectedAsset}
              activeGroup={activeGroup}
              onGroupChange={handleGroupChange}
              currency={currency}
              fxRate={fxRate}
              onSelectCurated={handleSelectCurated}
              onSelectSearchedToken={handleSelectSearchedToken}
            />

            {/* Mobile-first grid: AssetHeader -> FairPriceCard -> TimeMachineCard on < lg;
                Left column (Header + TimeMachine) + Right sticky column (FairPriceCard) on >= lg */}
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.15fr_0.85fr] lg:gap-x-10 lg:gap-y-5">
              <div className="lg:col-start-1 lg:row-start-1">
                <AssetHeader
                  asset={selectedAsset}
                  marketHours={snapshot.marketHours}
                  currency={currency}
                  fxRate={fxRate}
                  issuerMatch={quote?.issuerMatch ?? null}
                  safety={safetyByMint[selectedAsset.mint] ?? null}
                  safetyLoading={safetyLoadingMint === selectedAsset.mint}
                />
              </div>

              <div className="lg:col-start-2 lg:row-start-1 lg:row-span-2">
                <FairPriceCard
                  asset={selectedAsset}
                  side={tradeSide}
                  onSideChange={setTradeSide}
                  accountMode={accountMode}
                  onAccountModeChange={setAccountMode}
                  practiceAccount={practiceAccount}
                  onExecutePracticeTrade={handleExecutePracticeTrade}
                  onOpenPortfolio={() => setActiveView('portfolio')}
                  currency={currency}
                  fxRate={fxRate}
                  solUsd={snapshot.solUsd}
                  amountText={amountText}
                  onAmountTextChange={setAmountText}
                  sharesText={sharesText}
                  onSharesTextChange={setSharesText}
                  payWith={effectivePayWith}
                  onPayWithChange={setPayWith}
                  customPayToken={customPayToken}
                  walletPayOptions={walletPayOptions}
                  quote={quote}
                  quoteLoading={quoteLoading}
                  quoteError={quoteError}
                  walletAddress={walletAddress}
                  walletBalances={walletBalances}
                  walletConnecting={walletConnecting}
                  onConnectWallet={handleWalletConnect}
                  onSwapConfirmed={handleSwapConfirmed}
                />
              </div>

              <div className="lg:col-start-1 lg:row-start-2">
                <TimeMachineCard
                  asset={selectedAsset}
                  currency={currency}
                  fxRate={fxRate}
                  weeklyAmountLocal={weeklyAmountLocal}
                  onWeeklyAmountChange={setWeeklyAmountLocal}
                  windowDays={windowDays}
                  onWindowDaysChange={setWindowDays}
                  prices={historyPrices}
                  loading={historyLoading}
                  error={historyError}
                  onRetryHistory={handleRetryHistory}
                />
              </div>
            </div>
          </>
        )}

        <Separator />

        <footer className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-xs text-muted-foreground">
          <span>
            Market, RWA issuer, and onchain data powered by{' '}
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-foreground underline underline-offset-4 hover:text-primary"
            >
              CoinGecko API
            </a>
            .
          </span>
          <span>Live orders settle on Solana via Jupiter. Not financial advice.</span>
        </footer>
      </main>
    </div>
  );
}
