'use client';

import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  Clock,
  Copy,
  ExternalLink,
  Loader2,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import { CURRENCIES, CurrencyCode } from '@/lib/assets';
import { AssetDexPool, LiveAssetQuote } from '@/lib/coingecko';
import { FairPriceVerdict, MarketHoursInfo } from '@/lib/math/fairPrice';
import { formatFiat, formatPct, formatShares } from '@/lib/math/format';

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
  fxRate: number;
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
  fxRate,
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
  const sharePriceLocal = asset.priceUsd * fxRate;
  const currentPreviewKey = `${asset.symbol}:${currency}:${payWith}:${amountText}`;
  const previewData =
    previewState && previewState.key === currentPreviewKey ? previewState.data : null;
  const previewError =
    previewState && previewState.key === currentPreviewKey ? previewState.error : null;

  const blinkUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://slice.vercel.app';
    const usd = quote?.amountUsd && quote.amountUsd > 0 ? quote.amountUsd : 25;
    return `${origin}/api/actions/buy/${asset.symbol}?amountUsd=${usd.toFixed(2)}`;
  }, [asset.symbol, quote?.amountUsd]);

  const solanaPayUri = useMemo(() => `solana:${blinkUrl}`, [blinkUrl]);

  useEffect(() => {
    if (!shareOpen) return;
    let cancelled = false;
    QRCode.toDataURL(solanaPayUri, {
      width: 224,
      margin: 1,
      color: {
        dark: '#141716',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShareOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', handleKey);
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
  const verdictTone =
    verdict?.status === 'fair'
      ? {
          box: 'border-[#BCE2D1] bg-[#ECF7F2] text-[#0B6E4F]',
          sub: 'text-[#1E4F3D]',
          chip: 'bg-white/80 text-[#0B6E4F] border-[#CBE6DA]',
          Icon: ShieldCheck,
        }
      : verdict?.status === 'overpriced'
      ? {
          box: 'border-[#F0B9B0] bg-[#FCECE9] text-[#B02514]',
          sub: 'text-[#7C2014]',
          chip: 'bg-white/80 text-[#B02514] border-[#F0C4BC]',
          Icon: AlertTriangle,
        }
      : {
          box: 'border-[#EED4A2] bg-[#FDF4E3] text-[#8A4F0E]',
          sub: 'text-[#6C4212]',
          chip: 'bg-white/80 text-[#8A4F0E] border-[#ECD5A8]',
          Icon: Clock,
        };

  const receiptText = quote
    ? `Slice Fair Price Check: ${formatFiat(quote.amountLocal, currency)} -> ${formatShares(
        quote.sharesOut
      )} ${asset.name} (${asset.symbol}) on Solana via ${
        quote.jupiterRouteLabels.join(' + ') || 'Jupiter'
      }. Spread vs CoinGecko: ${formatPct(quote.verdict.spreadPct)}. Blink: ${blinkUrl}`
    : '';

  return (
    <section
      aria-label="Fair price calculator"
      className="rounded-2xl border border-[#E7E4DC] bg-white p-5 sm:p-8"
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {asset.imageUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={asset.imageUrl}
              alt={`${asset.name} logo`}
              width={40}
              height={40}
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-full border border-[#ECE9E1] bg-white object-cover"
            />
          ) : (
            <span
              className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-white"
              style={{ backgroundColor: asset.accentHex }}
            >
              {asset.name.slice(0, 2).toUpperCase()}
            </span>
          )}
          <div>
            <h1 className="text-xl font-bold tracking-[-0.025em] text-[#141716] sm:text-2xl">
              Buy a slice of {asset.name}
            </h1>
            <p className="text-xs text-[#5C635F] sm:text-sm">{asset.shortDesc}</p>
          </div>
        </div>

        <div className="text-left sm:text-right">
          <div className="text-xs text-[#5C635F]">1 full share</div>
          <div className="font-mono text-base font-semibold tabular-nums text-[#141716]">
            {formatFiat(sharePriceLocal, currency)}
            {currency !== 'USD' ? (
              <span className="ml-1.5 text-xs font-normal text-[#5C635F]">
                ({formatFiat(asset.priceUsd, 'USD')})
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Amount Input & Controls */}
      <div className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="slice-amount-input" className="text-xs font-medium text-[#5C635F]">
            You spend ({currencyCfg.name})
          </label>
          <div className="inline-flex items-center rounded-full border border-[#E7E4DC] bg-[#FAF9F6] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => onPayWithChange('USDC')}
              className={`slice-press rounded-full px-3 py-1 font-semibold ${
                payWith === 'USDC'
                  ? 'bg-white text-[#141716] border border-[#E2DFD6]'
                  : 'text-[#5C635F] hover:text-[#141716]'
              }`}
            >
              Pay with USDC
            </button>
            <button
              type="button"
              onClick={() => onPayWithChange('SOL')}
              className={`slice-press rounded-full px-3 py-1 font-semibold ${
                payWith === 'SOL'
                  ? 'bg-white text-[#141716] border border-[#E2DFD6]'
                  : 'text-[#5C635F] hover:text-[#141716]'
              }`}
            >
              Pay with SOL
            </button>
          </div>
        </div>

        <div className="mt-2 flex items-center rounded-xl border border-[#D9D5CB] bg-[#FAF9F6] px-4 py-3 transition-shadow focus-within:border-[#0B6E4F] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#0B6E4F]/20">
          <span className="mr-2 font-mono text-2xl font-semibold text-[#5C635F] sm:text-3xl">
            {currencyCfg.symbol}
          </span>
          <input
            id="slice-amount-input"
            type="text"
            inputMode="decimal"
            value={amountText}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/[^0-9.]/g, '');
              onAmountTextChange(cleaned);
            }}
            placeholder={String(currencyCfg.defaultAmount)}
            className="w-full bg-transparent font-mono text-3xl font-semibold tracking-[-0.02em] tabular-nums text-[#141716] outline-none focus-visible:outline-none sm:text-4xl"
          />
          <span className="ml-2 font-mono text-xs font-semibold text-[#5C635F]">
            {currency}
          </span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {currencyCfg.presets.map((preset) => {
            const isSelected = Math.abs(numericAmount - preset) < 0.001;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => onAmountTextChange(String(preset))}
                className={`slice-press rounded-full border px-3.5 py-1.5 font-mono text-xs font-semibold tabular-nums ${
                  isSelected
                    ? 'border-[#0B6E4F] bg-[#0B6E4F] text-white'
                    : 'border-[#E2DFD6] bg-white text-[#141716] hover:border-[#0B6E4F] hover:text-[#0B6E4F]'
                }`}
              >
                {formatFiat(preset, currency, { decimals: 0 })}
              </button>
            );
          })}
          <span className="ml-auto font-mono text-xs tabular-nums text-[#5C635F]">
            {quote ? `≈ ${formatFiat(quote.amountUsd, 'USD')}` : ''}
          </span>
        </div>
      </div>

      {/* Live Output Strip */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#ECE9E1] bg-[#FAF9F6] px-4 py-4">
        <div>
          <div className="text-xs font-medium text-[#5C635F]">Estimated shares received</div>
          <div className="mt-0.5 flex items-baseline gap-2">
            {quoteLoading && !quote ? (
              <span className="inline-flex items-center gap-2 text-base font-medium text-[#5C635F]">
                <Loader2 className="h-4 w-4 animate-spin" />
                Checking live Solana routes...
              </span>
            ) : quote ? (
              <>
                <span className="font-mono text-2xl font-bold tracking-[-0.02em] tabular-nums text-[#141716] sm:text-3xl">
                  {formatShares(quote.sharesOut)}
                </span>
                <span className="text-sm font-semibold text-[#141716]">
                  shares of {asset.name}
                </span>
              </>
            ) : (
              <span className="text-sm text-[#5C635F]">Enter an amount to check shares</span>
            )}
          </div>
        </div>

        {quote ? (
          <div className="flex flex-col items-start gap-0.5 text-xs text-[#5C635F] sm:items-end">
            <span className="font-mono tabular-nums">
              Paying {quote.payWith === 'SOL' ? `${quote.inputHuman.toFixed(4)} SOL` : `${quote.inputHuman.toFixed(2)} USDC`}
            </span>
            <span className="font-mono tabular-nums">
              Solana network fee ~{formatFiat(quote.estimatedNetworkFeeLocal, currency)}
            </span>
          </div>
        ) : null}
      </div>

      {/* Fair Price Shield Banner */}
      <div className="mt-4">
        {quoteError ? (
          <div className="rounded-xl border border-[#F0B9B0] bg-[#FCECE9] px-4 py-3.5 text-sm text-[#B02514]">
            {quoteError}
          </div>
        ) : verdict ? (
          <div className={`rounded-xl border px-4 py-4 ${verdictTone.box}`}>
            <div className="flex items-start gap-3">
              <verdictTone.Icon className="mt-0.5 h-5 w-5 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold">{verdict.headline}</p>
                  <span className="font-mono text-xs font-semibold tabular-nums">
                    {verdict.spreadPct >= 0 ? '+' : ''}
                    {verdict.spreadPct.toFixed(2)}% vs global price
                  </span>
                </div>
                <p className={`mt-1 text-xs leading-relaxed sm:text-[13px] ${verdictTone.sub}`}>
                  {verdict.status === 'caution' &&
                  !quote.marketHours.isRegularHours &&
                  verdict.spreadPct <= 0.6
                    ? `US markets are currently closed (${quote.marketHours.nextChangeText}), yet your best Solana route stays tight at ${formatPct(
                        verdict.spreadPct
                      )} versus the CoinGecko reference price.`
                    : verdict.summary}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {verdict.extraCostLocal > 0.01 ? (
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums ${verdictTone.chip}`}
                    >
                      Spread cost: {formatFiat(verdict.extraCostLocal, currency)}
                    </span>
                  ) : null}
                  {verdict.savedVsWorstPoolLocal >= 1 ? (
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums ${verdictTone.chip}`}
                    >
                      Avoided +{verdict.thinPoolTrapPct.toFixed(1)}% thin pool (saved{' '}
                      {formatFiat(verdict.savedVsWorstPoolLocal, currency)})
                    </span>
                  ) : null}
                  {verdict.savedVsBankWireLocal > 1 ? (
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums ${verdictTone.chip}`}
                    >
                      Saves ~{formatFiat(verdict.savedVsBankWireLocal, currency)} vs $25 bank wire
                    </span>
                  ) : null}
                </div>

                {verdict.status === 'overpriced' && verdict.recommendedSafeSplitLocal ? (
                  <div className="mt-3">
                    <button
                      type="button"
                      onClick={() =>
                        onAmountTextChange(String(Math.round(verdict.recommendedSafeSplitLocal!)))
                      }
                      className="slice-press inline-flex items-center gap-1.5 rounded-full bg-[#B02514] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#931E10]"
                    >
                      Use safer split ({formatFiat(verdict.recommendedSafeSplitLocal, currency)})
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Expandable proof drawer */}
            <div className="mt-3 border-t border-black/10 pt-2.5">
              <button
                type="button"
                onClick={() => setProofOpen((v) => !v)}
                aria-expanded={proofOpen}
                className="inline-flex items-center gap-1.5 text-xs font-semibold opacity-90 hover:opacity-100"
              >
                <span>See how Slice checked this</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    proofOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {proofOpen ? (
                <div className="mt-3 grid gap-2.5 rounded-lg bg-white/85 p-3 text-xs text-[#141716] sm:grid-cols-3">
                  <div>
                    <div className="text-[11px] text-[#5C635F]">CoinGecko global price</div>
                    <div className="mt-0.5 font-mono font-semibold tabular-nums">
                      {formatFiat(quote.referenceUsd, 'USD')}
                      {currency !== 'USD' ? ` (${formatFiat(quote.referenceLocal, currency)})` : ''}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#5C635F]">Best Solana route price</div>
                    <div className="mt-0.5 font-mono font-semibold tabular-nums">
                      {formatFiat(quote.effectiveExecutionUsd, 'USD')} via{' '}
                      {quote.jupiterRouteLabels.join(' + ') || 'Jupiter'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#5C635F]">Solana pools scanned</div>
                    <div className="mt-0.5 font-mono font-semibold tabular-nums">
                      {quote.proof.poolsCompared} live pools
                      {quote.proof.bestPool
                        ? ` (top depth $${Math.round(quote.proof.bestPool.reserveUsd).toLocaleString(
                            'en-US'
                          )})`
                        : ''}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="h-24 animate-pulse rounded-xl border border-[#ECE9E1] bg-[#FAF9F6]" />
        )}
      </div>

      {/* Primary Consumer Actions */}
      <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
        <button
          type="button"
          onClick={handlePreviewSwap}
          disabled={previewLoading || !quote || !Number.isFinite(numericAmount) || numericAmount <= 0}
          className="slice-press inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#0B6E4F] px-5 py-3.5 text-sm font-semibold text-white hover:bg-[#095B41] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {previewLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Simulating on Solana mainnet...
            </>
          ) : (
            <>
              Preview Solana Swap
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => setShareOpen(true)}
          disabled={!quote}
          className="slice-press inline-flex items-center justify-center gap-2 rounded-xl border border-[#D9D5CB] bg-white px-5 py-3.5 text-sm font-semibold text-[#141716] hover:border-[#0B6E4F] hover:text-[#0B6E4F] disabled:opacity-60"
        >
          <QrCode className="h-4 w-4" />
          Share / QR
        </button>
      </div>

      {/* Inline Mainnet Swap Simulation Proof */}
      {previewError ? (
        <div className="mt-4 rounded-xl border border-[#F0B9B0] bg-[#FCECE9] px-4 py-3 text-xs text-[#B02514]">
          {previewError}
        </div>
      ) : null}

      {previewData ? (
        <div className="mt-4 rounded-xl border border-[#CBE6DA] bg-[#FAF9F6] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0B6E4F]">
              <ShieldCheck className="h-4 w-4" />
              <span>
                {previewData.txBuilt
                  ? 'Solana mainnet route verified'
                  : 'Jupiter quote verified'}
              </span>
            </div>
            {previewData.simulationSlot ? (
              <span className="font-mono text-xs tabular-nums text-[#5C635F]">
                Slot #{previewData.simulationSlot.toLocaleString('en-US')}
              </span>
            ) : null}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div>
              <div className="text-[#5C635F]">Shares quoted</div>
              <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#141716]">
                {formatShares(previewData.sharesOut)} {previewData.symbol}
              </div>
            </div>
            <div>
              <div className="text-[#5C635F]">Network fee</div>
              <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#141716]">
                {typeof previewData.networkFeeLocal === 'number'
                  ? formatFiat(previewData.networkFeeLocal, currency)
                  : '~0.00001 SOL'}
              </div>
            </div>
            <div>
              <div className="text-[#5C635F]">Transaction size</div>
              <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#141716]">
                {previewData.txBytes ? `${previewData.txBytes} bytes (v0)` : 'Quote only'}
              </div>
            </div>
            <div>
              <div className="text-[#5C635F]">Compute budget</div>
              <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#141716]">
                {previewData.computeUnitLimit
                  ? `${previewData.computeUnitLimit.toLocaleString('en-US')} CU`
                  : previewData.routeLabels.join(', ') || 'Jupiter'}
              </div>
            </div>
          </div>

          <p className="mt-3 text-xs text-[#5C635F]">
            Route: <strong className="text-[#141716]">{previewData.routeLabels.join(' -> ') || 'Jupiter'}</strong>.{' '}
            {previewData.isDemoWallet
              ? 'Simulated read-only with a public reference wallet. Connect Phantom or Solflare to preview with your own balances.'
              : 'Simulated cleanly for your connected Solana wallet.'}
          </p>
        </div>
      ) : null}

      {/* Share / Solana Pay QR + Blink Modal */}
      {shareOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
          onClick={() => setShareOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="slice-share-title"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#E7E4DC] bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="slice-share-title"
                  className="text-lg font-bold tracking-[-0.02em] text-[#141716]"
                >
                  Share {asset.name} on Solana
                </h3>
                <p className="mt-0.5 text-xs text-[#5C635F]">
                  Scan with a Solana Pay mobile wallet or share the Blink URL anywhere.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                aria-label="Close share dialog"
                className="rounded-lg p-1.5 text-[#5C635F] hover:bg-[#FAF9F6] hover:text-[#141716]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex flex-col items-center rounded-xl border border-[#ECE9E1] bg-[#FAF9F6] p-5">
              {qrDataUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={qrDataUrl}
                  alt={`Solana Pay QR code to buy ${asset.name}`}
                  width={196}
                  height={196}
                  className="h-[196px] w-[196px] rounded-xl border border-[#E7E4DC] bg-white p-2"
                />
              ) : (
                <div className="flex h-[196px] w-[196px] items-center justify-center rounded-xl border border-[#E7E4DC] bg-white text-xs text-[#5C635F]">
                  Generating QR...
                </div>
              )}
              <div className="mt-3 text-center text-xs text-[#5C635F]">
                <span className="font-semibold text-[#141716]">
                  {quote ? formatFiat(quote.amountLocal, currency) : ''}
                </span>{' '}
                into {asset.name} ({asset.symbol}) via Jupiter
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              <div>
                <div className="mb-1 text-xs font-medium text-[#5C635F]">Solana Blink URL</div>
                <div className="flex items-center gap-2 rounded-xl border border-[#E2DFD6] bg-[#FAF9F6] px-3 py-2">
                  <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-[#141716]">
                    {blinkUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy(blinkUrl, 'blink')}
                    className="slice-press inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#0B6E4F] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#095B41]"
                  >
                    {copiedKey === 'blink' ? (
                      <>
                        <Check className="h-3.5 w-3.5" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copy
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleCopy(receiptText, 'receipt')}
                  className="slice-press inline-flex items-center gap-1.5 rounded-lg border border-[#D9D5CB] bg-white px-3 py-2 text-xs font-semibold text-[#141716] hover:border-[#0B6E4F] hover:text-[#0B6E4F]"
                >
                  {copiedKey === 'receipt' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#0B6E4F]" /> Receipt copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" /> Copy summary
                    </>
                  )}
                </button>

                <a
                  href={`https://dial.to/?action=${encodeURIComponent(solanaPayUri)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B6E4F] hover:underline"
                >
                  Open in dial.to
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
