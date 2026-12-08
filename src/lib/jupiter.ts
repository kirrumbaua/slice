import { SOL_MINT, USDC_MINT } from '@/lib/assets';
import { getCachedOrFetch } from '@/lib/cache';

export const FALLBACK_SIM_WALLET = 'vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg';

export interface JupiterQuoteRaw {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold?: string;
  swapMode?: string;
  slippageBps?: number;
  priceImpactPct?: string;
  routePlan?: Array<{
    percent?: number;
    swapInfo?: {
      ammKey?: string;
      label?: string;
      inputMint?: string;
      outputMint?: string;
      inAmount?: string;
      outAmount?: string;
    };
  }>;
}

export interface JupiterSwapRaw {
  swapTransaction?: string;
  lastValidBlockHeight?: number;
  prioritizationFeeLamports?: number;
  computeUnitLimit?: number;
  simulationSlot?: number;
  transactionVersion?: string | number;
  simulationError?: unknown;
}

export interface CustomPayTokenSpec {
  mint: string;
  decimals: number;
  priceUsd: number;
  symbol: string;
}

export function getPayMintAndRawAmount(
  amountUsd: number,
  payWith: string,
  solUsd: number,
  customPayToken?: CustomPayTokenSpec | null
): { inputMint: string; amountRaw: string; inputHuman: number; inputDecimals: number } {
  const safeUsd = Math.max(0.5, Number.isFinite(amountUsd) ? amountUsd : 10);

  if (
    customPayToken &&
    customPayToken.mint &&
    customPayToken.priceUsd > 0 &&
    Number.isFinite(customPayToken.decimals)
  ) {
    const scale = Math.pow(10, customPayToken.decimals);
    const humanAmt = safeUsd / customPayToken.priceUsd;
    const raw = Math.max(1, Math.round(humanAmt * scale));
    return {
      inputMint: customPayToken.mint,
      amountRaw: String(raw),
      inputHuman: raw / scale,
      inputDecimals: customPayToken.decimals,
    };
  }

  if (payWith === 'SOL') {
    const safeSolUsd = Number.isFinite(solUsd) && solUsd > 0 ? solUsd : 100;
    const solAmount = safeUsd / safeSolUsd;
    const lamports = Math.max(100_000, Math.round(solAmount * 1_000_000_000));
    return {
      inputMint: SOL_MINT,
      amountRaw: String(lamports),
      inputHuman: lamports / 1_000_000_000,
      inputDecimals: 9,
    };
  }

  const microUsdc = Math.max(500_000, Math.round(safeUsd * 1_000_000));
  return {
    inputMint: USDC_MINT,
    amountRaw: String(microUsdc),
    inputHuman: microUsdc / 1_000_000,
    inputDecimals: 6,
  };
}

export function getSellRawAmount(
  shares: number,
  decimals: number
): { amountRaw: string; sharesClean: number } {
  const safeShares = Math.max(0.000001, Number.isFinite(shares) ? shares : 0.01);
  const scale = Math.pow(10, decimals);
  const raw = Math.max(1, Math.round(safeShares * scale));
  return {
    amountRaw: String(raw),
    sharesClean: raw / scale,
  };
}

export function getSettlementMint(receiveIn: string): {
  outputMint: string;
  outputDecimals: number;
} {
  if (receiveIn === 'SOL') {
    return { outputMint: SOL_MINT, outputDecimals: 9 };
  }
  return { outputMint: USDC_MINT, outputDecimals: 6 };
}

export function extractRouteLabels(quote: JupiterQuoteRaw): string[] {
  const labels = (quote.routePlan || [])
    .map((step) => step.swapInfo?.label?.trim())
    .filter((label): label is string => Boolean(label));
  return Array.from(new Set(labels));
}

export async function getJupiterQuote(params: {
  inputMint: string;
  outputMint: string;
  amountRaw: string;
  slippageBps?: number;
}): Promise<{ quote: JupiterQuoteRaw; cached: boolean }> {
  const slippageBps = Math.min(5000, Math.max(10, Math.round(params.slippageBps ?? 100)));
  const cacheKey = `slice:jup:${params.inputMint}:${params.outputMint}:${params.amountRaw}:${slippageBps}`;

  const { data, cached } = await getCachedOrFetch(cacheKey, 15_000, async () => {
    const url = `https://lite-api.jup.ag/swap/v1/quote?inputMint=${encodeURIComponent(
      params.inputMint
    )}&outputMint=${encodeURIComponent(params.outputMint)}&amount=${encodeURIComponent(
      params.amountRaw
    )}&slippageBps=${slippageBps}`;

    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Slice/1.0 (https://github.com/kirrumbaua/slice)',
      },
      cache: 'no-store',
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Jupiter quote HTTP ${res.status}: ${txt.slice(0, 120)}`);
    }

    return (await res.json()) as JupiterQuoteRaw;
  });

  return { quote: data, cached };
}

export async function buildJupiterSwap(params: {
  quote: JupiterQuoteRaw;
  userPublicKey: string;
}): Promise<JupiterSwapRaw> {
  const res = await fetch('https://lite-api.jup.ag/swap/v1/swap', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'Slice/1.0 (https://github.com/kirrumbaua/slice)',
    },
    body: JSON.stringify({
      quoteResponse: params.quote,
      userPublicKey: params.userPublicKey,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
    }),
    cache: 'no-store',
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Jupiter swap HTTP ${res.status}: ${txt.slice(0, 120)}`);
  }

  return (await res.json()) as JupiterSwapRaw;
}
