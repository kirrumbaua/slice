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
          box: 'border-[#A3F000]/30 bg-[#A3F000]/[0.07] text-[#C8FA5F]',
          sub: 'text-[#C8D4BD]',
          chip: 'bg-[#0D110A]/75 text-[#C8FA5F] border-[#A3F000]/25',
          Icon: ShieldCheck,
        }
      : verdict?.status === 'overpriced'
      ? {
          box: 'border-[#FF635C]/35 bg-[#FF635C]/[0.09] text-[#FF857F]',
          sub: 'text-[#E7C2C0]',
          chip: 'bg-[#190D0D]/80 text-[#FFA39E] border-[#FF635C]/30',
          Icon: AlertTriangle,
        }
      : {
          box: 'border-[#F5B32E]/30 bg-[#F5B32E]/[0.08] text-[#F7CA6B]',
          sub: 'text-[#DCD2BE]',
          chip: 'bg-[#17130B]/80 text-[#F7CA6B] border-[#F5B32E]/25',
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
      className="rounded-2xl border border-[#22262E] bg-[#121418] p-5 sm:p-6 lg:sticky lg:top-[84px]"
    >
      {/* Ticket Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold tracking-[-0.02em] text-[#F5F6F7]">
          Buy a slice of {asset.name}
        </h2>
        <div className="inline-flex items-center rounded-full border border-[#242933] bg-[#0B0C0F] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => onPayWithChange('USDC')}
            className={`slice-press rounded-full px-2.5 py-1 font-semibold ${
              payWith === 'USDC'
                ? 'bg-[#20242D] text-[#F5F6F7]'
                : 'text-[#98A0AC] hover:text-[#F5F6F7]'
            }`}
          >
            Pay with USDC
          </button>
          <button
            type="button"
            onClick={() => onPayWithChange('SOL')}
            className={`slice-press rounded-full px-2.5 py-1 font-semibold ${
              payWith === 'SOL'
                ? 'bg-[#20242D] text-[#F5F6F7]'
                : 'text-[#98A0AC] hover:text-[#F5F6F7]'
            }`}
          >
            Pay with SOL
          </button>
        </div>
      </div>

      {/* Amount Input */}
      <div className="mt-4">
        <div className="flex items-center justify-between text-xs text-[#98A0AC]">
          <label htmlFor="slice-amount-input" className="font-medium">
            You spend ({currencyCfg.name})
          </label>
          <span className="font-mono tabular-nums">
            {quote ? `≈ ${formatFiat(quote.amountUsd, 'USD')}` : ''}
          </span>
        </div>

        <div className="mt-2 flex items-center rounded-xl border border-[#282D37] bg-[#0B0C0F] px-3.5 py-3 transition-shadow focus-within:border-[#A3F000] focus-within:ring-2 focus-within:ring-[#A3F000]/20">
          <span className="mr-2 font-mono text-2xl font-semibold text-[#8E96A4] sm:text-3xl">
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
            className="w-full bg-transparent font-mono text-3xl font-semibold tracking-[-0.02em] tabular-nums text-[#F5F6F7] outline-none focus-visible:outline-none sm:text-4xl"
          />
          <span className="ml-2 font-mono text-xs font-semibold text-[#8E96A4]">
            {currency}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {currencyCfg.presets.map((preset) => {
            const isSelected = Math.abs(numericAmount - preset) < 0.001;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => onAmountTextChange(String(preset))}
                className={`slice-press rounded-full border px-3 py-1 font-mono text-xs font-semibold tabular-nums ${
                  isSelected
                    ? 'border-[#A3F000] bg-[#A3F000] text-[#090A0C]'
                    : 'border-[#262B34] bg-[#181B21] text-[#D8DCE3] hover:border-[#3E4656] hover:text-[#F5F6F7]'
                }`}
              >
                {formatFiat(preset, currency, { decimals: 0 })}
              </button>
            );
          })}
        </div>
      </div>

      {/* Estimated Shares Readout */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E222B] bg-[#0B0C0F] px-3.5 py-3.5">
        <div>
          <div className="text-[11px] font-medium text-[#98A0AC]">Estimated shares received</div>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            {quoteLoading && !quote ? (
              <span className="inline-flex items-center gap-2 text-sm font-medium text-[#98A0AC]">
                <Loader2 className="h-4 w-4 animate-spin text-[#A3F000]" />
                Checking live Solana routes...
              </span>
            ) : quote ? (
              <>
                <span className="font-mono text-2xl font-bold tracking-[-0.02em] tabular-nums text-[#F5F6F7]">
                  {formatShares(quote.sharesOut)}
                </span>
                <span className="text-xs font-semibold text-[#D8DCE3]">
                  shares of {asset.name}
                </span>
              </>
            ) : (
              <span className="text-xs text-[#98A0AC]">Enter an amount to check shares</span>
            )}
          </div>
        </div>

        {quote ? (
          <div className="flex flex-col items-start gap-0.5 text-[11px] text-[#98A0AC] sm:items-end">
            <span className="font-mono tabular-nums text-[#D8DCE3]">
              {quote.payWith === 'SOL'
                ? `${quote.inputHuman.toFixed(4)} SOL`
                : `${quote.inputHuman.toFixed(2)} USDC`}
            </span>
            <span className="font-mono tabular-nums">
              Solana fee ~{formatFiat(quote.estimatedNetworkFeeLocal, currency)}
            </span>
          </div>
        ) : null}
      </div>

      {/* Fair Price Shield Panel */}
      <div className="mt-4">
        {quoteError ? (
          <div className="rounded-xl border border-[#FF635C]/35 bg-[#FF635C]/10 px-3.5 py-3 text-xs text-[#FFA39E]">
            {quoteError}
          </div>
        ) : verdict ? (
          <div className={`rounded-xl border px-3.5 py-3.5 ${verdictTone.box}`}>
            <div className="flex items-start gap-2.5">
              <verdictTone.Icon className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <p className="text-xs font-bold sm:text-[13px]">{verdict.headline}</p>
                  <span className="font-mono text-[11px] font-semibold tabular-nums">
                    {verdict.spreadPct >= 0 ? '+' : ''}
                    {verdict.spreadPct.toFixed(2)}% vs global
                  </span>
                </div>
                <p className={`mt-1 text-xs leading-relaxed ${verdictTone.sub}`}>
                  {verdict.status === 'caution' &&
                  !quote.marketHours.isRegularHours &&
                  verdict.spreadPct <= 0.6
                    ? `US markets are closed (${quote.marketHours.nextChangeText}), yet your best Solana route stays tight at ${formatPct(
                        verdict.spreadPct
                      )} versus CoinGecko.`
                    : verdict.summary}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {verdict.extraCostLocal > 0.01 ? (
                    <span
                      className={`inline-flex items-center rounded-lg border px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums ${verdictTone.chip}`}
                    >
                      Spread cost: {formatFiat(verdict.extraCostLocal, currency)}
                    </span>
                  ) : null}
                  {verdict.savedVsWorstPoolLocal >= 1 ? (
                    <span
                      className={`inline-flex items-center rounded-lg border px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums ${verdictTone.chip}`}
                    >
                      Avoided +{verdict.thinPoolTrapPct.toFixed(1)}% thin pool (saved{' '}
                      {formatFiat(verdict.savedVsWorstPoolLocal, currency)})
                    </span>
                  ) : null}
                  {verdict.savedVsBankWireLocal > 1 ? (
                    <span
                      className={`inline-flex items-center rounded-lg border px-2.5 py-1 font-mono text-[11px] font-medium tabular-nums ${verdictTone.chip}`}
                    >
                      Saves ~{formatFiat(verdict.savedVsBankWireLocal, currency)} vs $25 wire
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
                      className="slice-press inline-flex items-center gap-1.5 rounded-full bg-[#FF635C] px-3.5 py-1.5 text-xs font-bold text-[#090A0C] hover:bg-[#FF7D77]"
                    >
                      Use safer split ({formatFiat(verdict.recommendedSafeSplitLocal, currency)})
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}
              </div>
            </div>

            {/* Expandable Proof Disclosure */}
            <div className="mt-3 border-t border-white/10 pt-2.5">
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
                <div className="mt-2.5 grid gap-2 rounded-lg border border-white/10 bg-[#0B0C0F]/90 p-3 text-xs text-[#F5F6F7]">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[11px] text-[#98A0AC]">CoinGecko global price</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatFiat(quote.referenceUsd, 'USD')}
                      {currency !== 'USD' ? ` (${formatFiat(quote.referenceLocal, currency)})` : ''}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[11px] text-[#98A0AC]">Best Solana route</span>
                    <span className="text-right font-mono font-semibold tabular-nums">
                      {formatFiat(quote.effectiveExecutionUsd, 'USD')} via{' '}
                      {quote.jupiterRouteLabels.join(' + ') || 'Jupiter'}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[11px] text-[#98A0AC]">Solana pools scanned</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {quote.proof.poolsCompared} pools
                      {quote.proof.bestPool
                        ? ` ($${Math.round(quote.proof.bestPool.reserveUsd).toLocaleString(
                            'en-US'
                          )} top depth)`
                        : ''}
                    </span>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="h-24 animate-pulse rounded-xl border border-[#1E222B] bg-[#0B0C0F]" />
        )}
      </div>

      {/* Primary Consumer Actions */}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={handlePreviewSwap}
          disabled={previewLoading || !quote || !Number.isFinite(numericAmount) || numericAmount <= 0}
          className="slice-press inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#A3F000] px-4 py-3.5 text-sm font-bold text-[#090A0C] hover:bg-[#B4FF1A] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {previewLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Simulating on mainnet...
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
          className="slice-press inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#2A303B] bg-[#181B21] px-4 py-3.5 text-sm font-semibold text-[#F5F6F7] hover:border-[#A3F000] hover:text-[#A3F000] disabled:opacity-50"
        >
          <QrCode className="h-4 w-4" />
          Share / QR
        </button>
      </div>

      {/* Inline Mainnet Swap Simulation Proof */}
      {previewError ? (
        <div className="mt-3 rounded-xl border border-[#FF635C]/35 bg-[#FF635C]/10 px-3.5 py-2.5 text-xs text-[#FFA39E]">
          {previewError}
        </div>
      ) : null}

      {previewData ? (
        <div className="mt-4 rounded-xl border border-[#A3F000]/25 bg-[#0B0C0F] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#A3F000]">
              <ShieldCheck className="h-4 w-4" />
              <span>
                {previewData.txBuilt ? 'Mainnet route verified' : 'Jupiter quote verified'}
              </span>
            </div>
            {previewData.simulationSlot ? (
              <span className="font-mono text-[11px] tabular-nums text-[#98A0AC]">
                Slot #{previewData.simulationSlot.toLocaleString('en-US')}
              </span>
            ) : null}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <div className="text-[11px] text-[#98A0AC]">Shares quoted</div>
              <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#F5F6F7]">
                {formatShares(previewData.sharesOut)} {previewData.symbol}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#98A0AC]">Network fee</div>
              <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#F5F6F7]">
                {typeof previewData.networkFeeLocal === 'number'
                  ? formatFiat(previewData.networkFeeLocal, currency)
                  : '~0.00001 SOL'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#98A0AC]">Transaction size</div>
              <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#F5F6F7]">
                {previewData.txBytes ? `${previewData.txBytes} bytes (v0)` : 'Quote only'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#98A0AC]">Compute budget</div>
              <div className="mt-0.5 font-mono font-semibold tabular-nums text-[#F5F6F7]">
                {previewData.computeUnitLimit
                  ? `${previewData.computeUnitLimit.toLocaleString('en-US')} CU`
                  : previewData.routeLabels.join(', ') || 'Jupiter'}
              </div>
            </div>
          </div>

          <p className="mt-2.5 text-[11px] leading-relaxed text-[#98A0AC]">
            Route:{' '}
            <strong className="text-[#F5F6F7]">
              {previewData.routeLabels.join(' -> ') || 'Jupiter'}
            </strong>
            .{' '}
            {previewData.isDemoWallet
              ? 'Read-only simulation with a public reference wallet.'
              : 'Simulated for your connected Solana wallet.'}
          </p>
        </div>
      ) : null}

      {/* Share / Solana Pay QR + Blink Modal */}
      {shareOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setShareOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="slice-share-title"
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#262B34] bg-[#121418] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="slice-share-title"
                  className="text-lg font-bold tracking-[-0.02em] text-[#F5F6F7]"
                >
                  Share {asset.name} on Solana
                </h3>
                <p className="mt-0.5 text-xs text-[#98A0AC]">
                  Scan with Phantom or Solflare mobile, or share the Solana Blink URL anywhere.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                aria-label="Close share dialog"
                className="rounded-lg p-1.5 text-[#98A0AC] hover:bg-[#1B1F27] hover:text-[#F5F6F7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 flex flex-col items-center rounded-xl border border-[#22262E] bg-[#0B0C0F] p-5">
              {qrDataUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={qrDataUrl}
                  alt={`Solana Pay QR code to buy ${asset.name}`}
                  width={196}
                  height={196}
                  className="h-[196px] w-[196px] rounded-xl bg-white p-2.5"
                />
              ) : (
                <div className="flex h-[196px] w-[196px] items-center justify-center rounded-xl bg-white text-xs text-[#090A0C]">
                  Generating QR...
                </div>
              )}
              <div className="mt-3 text-center text-xs text-[#98A0AC]">
                <span className="font-mono font-semibold text-[#F5F6F7]">
                  {quote ? formatFiat(quote.amountLocal, currency) : ''}
                </span>{' '}
                into {asset.name} ({asset.symbol}) via Jupiter
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              <div>
                <div className="mb-1 text-xs font-medium text-[#98A0AC]">Solana Blink URL</div>
                <div className="flex items-center gap-2 rounded-xl border border-[#262B34] bg-[#0B0C0F] px-3 py-2">
                  <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-[#F5F6F7]">
                    {blinkUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy(blinkUrl, 'blink')}
                    className="slice-press inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#A3F000] px-2.5 py-1.5 text-xs font-bold text-[#090A0C] hover:bg-[#B4FF1A]"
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
                  className="slice-press inline-flex items-center gap-1.5 rounded-lg border border-[#2A303B] bg-[#181B21] px-3 py-2 text-xs font-semibold text-[#F5F6F7] hover:border-[#A3F000] hover:text-[#A3F000]"
                >
                  {copiedKey === 'receipt' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#A3F000]" /> Receipt copied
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
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#A3F000] underline-offset-4 hover:underline"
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
