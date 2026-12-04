import { ASSETS, CurrencyCode, SliceAsset } from '@/lib/assets';
import { getCachedOrFetch } from '@/lib/cache';
import { computeMarketHours, MarketHoursInfo } from '@/lib/math/fairPrice';

export type CoinGeckoTier = 'PRO' | 'DEMO' | 'PUBLIC';

export interface LiveAssetQuote extends SliceAsset {
  priceUsd: number;
  change24hPct: number;
  volume24hUsd: number;
  imageUrl: string | null;
}

export interface FxRatesResult {
  rates: Record<CurrencyCode, number>;
  solUsd: number;
  updatedAt: number;
}

export interface AssetsSnapshot {
  tier: CoinGeckoTier;
  assets: LiveAssetQuote[];
  fxRates: Record<CurrencyCode, number>;
  solUsd: number;
  marketHours: MarketHoursInfo;
  updatedAt: number;
}

export interface AssetDexPool {
  address: string;
  name: string;
  dex: string;
  priceUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
}

export interface AssetPoolsResult {
  pools: AssetDexPool[];
  bestPool: AssetDexPool | null;
  worstPool: AssetDexPool | null;
  cached: boolean;
}

interface CoinGeckoMarketRow {
  id?: string;
  symbol?: string;
  name?: string;
  image?: string;
  current_price?: number;
  price_change_percentage_24h?: number;
  total_volume?: number;
}

interface RawIncludedItem {
  id: string;
  type: string;
  attributes?: Record<string, unknown>;
}

interface RawPoolItem {
  id: string;
  type: string;
  attributes?: Record<string, unknown>;
  relationships?: {
    base_token?: { data?: { id?: string } };
    quote_token?: { data?: { id?: string } };
    dex?: { data?: { id?: string } };
  };
}

const FALLBACK_FX: Record<CurrencyCode, number> = {
  PHP: 58.5,
  USD: 1,
  EUR: 0.94,
  INR: 84.5,
  BRL: 5.9,
  NGN: 1620,
  JPY: 151,
  SGD: 1.34,
};

export function getActiveCoinGeckoTier(): CoinGeckoTier {
  if (process.env.COINGECKO_API_KEY?.trim()) return 'PRO';
  if (process.env.COINGECKO_DEMO_API_KEY?.trim()) return 'DEMO';
  return 'PUBLIC';
}

function getCoreBaseAndHeaders(): { baseUrl: string; headers: Record<string, string> } {
  const proKey = process.env.COINGECKO_API_KEY?.trim();
  const demoKey = process.env.COINGECKO_DEMO_API_KEY?.trim();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'Slice/1.0 (https://github.com/kirrumbaua/slice)',
  };

  if (proKey) {
    headers['x-cg-pro-api-key'] = proKey;
    return { baseUrl: 'https://pro-api.coingecko.com/api/v3', headers };
  }
  if (demoKey) {
    headers['x-cg-demo-api-key'] = demoKey;
    return { baseUrl: 'https://api.coingecko.com/api/v3', headers };
  }
  return { baseUrl: 'https://api.coingecko.com/api/v3', headers };
}

function getOnchainBaseAndHeaders(usePublicFallback = false): {
  baseUrl: string;
  headers: Record<string, string>;
} {
  const proKey = !usePublicFallback ? process.env.COINGECKO_API_KEY?.trim() : undefined;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'Slice/1.0 (https://github.com/kirrumbaua/slice)',
  };

  if (proKey) {
    headers['x-cg-pro-api-key'] = proKey;
    return { baseUrl: 'https://pro-api.coingecko.com/api/v3/onchain', headers };
  }
  return { baseUrl: 'https://api.geckoterminal.com/api/v2', headers };
}

async function fetchJson<T>(url: string, headers: Record<string, string>): Promise<T> {
  const res = await fetch(url, { headers, cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
  }
  return (await res.json()) as T;
}

async function fetchOnchainJson<T>(pathAndQuery: string): Promise<T> {
  const primary = getOnchainBaseAndHeaders(false);
  try {
    return await fetchJson<T>(`${primary.baseUrl}${pathAndQuery}`, primary.headers);
  } catch (err) {
    if (primary.baseUrl.includes('pro-api.coingecko.com')) {
      const fallback = getOnchainBaseAndHeaders(true);
      return await fetchJson<T>(`${fallback.baseUrl}${pathAndQuery}`, fallback.headers);
    }
    throw err;
  }
}

function toNum(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function stripSolanaPrefix(id?: string): string {
  if (!id) return '';
  return id.startsWith('solana_') ? id.slice('solana_'.length) : id;
}

function cleanImageUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'missing.png' || !trimmed.startsWith('http')) {
    return null;
  }
  return trimmed;
}

export async function getFxRates(): Promise<FxRatesResult> {
  const { baseUrl, headers } = getCoreBaseAndHeaders();
  const { data, updatedAt } = await getCachedOrFetch('slice:fx_rates', 60_000, async () => {
    const payload = await fetchJson<{
      'usd-coin'?: Record<string, number>;
      solana?: Record<string, number>;
    }>(
      `${baseUrl}/simple/price?ids=usd-coin,solana&vs_currencies=usd,php,eur,inr,brl,ngn,jpy,sgd`,
      headers
    );

    const usdc = payload['usd-coin'] || {};
    const usdcUsd = toNum(usdc.usd, 1) || 1;
    const solUsd = toNum(payload.solana?.usd, 0);

    const rates: Record<CurrencyCode, number> = {
      PHP: toNum(usdc.php, FALLBACK_FX.PHP) / usdcUsd,
      USD: 1,
      EUR: toNum(usdc.eur, FALLBACK_FX.EUR) / usdcUsd,
      INR: toNum(usdc.inr, FALLBACK_FX.INR) / usdcUsd,
      BRL: toNum(usdc.brl, FALLBACK_FX.BRL) / usdcUsd,
      NGN: toNum(usdc.ngn, FALLBACK_FX.NGN) / usdcUsd,
      JPY: toNum(usdc.jpy, FALLBACK_FX.JPY) / usdcUsd,
      SGD: toNum(usdc.sgd, FALLBACK_FX.SGD) / usdcUsd,
    };

    return { rates, solUsd };
  });

  return {
    rates: data.rates,
    solUsd: data.solUsd,
    updatedAt,
  };
}

export async function getAssetsSnapshot(): Promise<AssetsSnapshot> {
  const tier = getActiveCoinGeckoTier();
  const { baseUrl, headers } = getCoreBaseAndHeaders();
  const idsParam = ASSETS.map((a) => a.coingeckoId).join(',');

  const [marketsResult, fxResult] = await Promise.all([
    getCachedOrFetch('slice:markets:8', 60_000, async () => {
      const rows = await fetchJson<CoinGeckoMarketRow[]>(
        `${baseUrl}/coins/markets?vs_currency=usd&ids=${encodeURIComponent(
          idsParam
        )}&order=market_cap_desc&per_page=20&page=1&sparkline=false`,
        headers
      );
      return Array.isArray(rows) ? rows : [];
    }),
    getFxRates(),
  ]);

  const byId = new Map<string, CoinGeckoMarketRow>();
  for (const row of marketsResult.data) {
    if (row.id) byId.set(row.id.toLowerCase(), row);
  }

  const assets: LiveAssetQuote[] = ASSETS.map((asset) => {
    const row = byId.get(asset.coingeckoId.toLowerCase());
    return {
      ...asset,
      priceUsd: toNum(row?.current_price, 0),
      change24hPct: toNum(row?.price_change_percentage_24h, 0),
      volume24hUsd: toNum(row?.total_volume, 0),
      imageUrl: cleanImageUrl(row?.image),
    };
  });

  return {
    tier,
    assets,
    fxRates: fxResult.rates,
    solUsd: fxResult.solUsd,
    marketHours: computeMarketHours(),
    updatedAt: Math.max(marketsResult.updatedAt, fxResult.updatedAt),
  };
}

export async function getAssetPools(
  symbol: string,
  mint: string,
  referenceUsd = 0
): Promise<AssetPoolsResult> {
  const key = `slice:pools:${symbol.toLowerCase()}:${mint}`;
  const { data, cached } = await getCachedOrFetch(key, 90_000, async () => {
    const payload = await fetchOnchainJson<{
      data?: RawPoolItem[];
      included?: RawIncludedItem[];
    }>(
      `/search/pools?query=${encodeURIComponent(
        symbol
      )}&network=solana&include=base_token,quote_token,dex&page=1`
    );

    const tokenAddrById = new Map<string, string>();
    const dexNameById = new Map<string, string>();
    for (const item of payload.included || []) {
      const a = item.attributes || {};
      if (item.type === 'token') {
        tokenAddrById.set(item.id, String(a.address || stripSolanaPrefix(item.id)));
      } else if (item.type === 'dex') {
        dexNameById.set(item.id, String(a.name || item.id));
      }
    }

    const pools: AssetDexPool[] = [];
    for (const raw of payload.data || []) {
      const a = raw.attributes || {};
      const baseId = raw.relationships?.base_token?.data?.id || '';
      const quoteId = raw.relationships?.quote_token?.data?.id || '';
      const dexId = raw.relationships?.dex?.data?.id || '';

      const baseMint = tokenAddrById.get(baseId) || stripSolanaPrefix(baseId);
      const quoteMint = tokenAddrById.get(quoteId) || stripSolanaPrefix(quoteId);
      if (baseMint !== mint && quoteMint !== mint) continue;

      const isBase = baseMint === mint;
      const priceUsd = toNum(isBase ? a.base_token_price_usd : a.quote_token_price_usd, 0);
      const reserveUsd = toNum(a.reserve_in_usd, 0);
      const volObj = (a.volume_usd as Record<string, unknown>) || {};
      const volume24hUsd = toNum(volObj.h24, 0);

      if (priceUsd <= 0 || reserveUsd <= 0) continue;

      pools.push({
        address: String(a.address || stripSolanaPrefix(raw.id)),
        name: String(a.name || `${symbol} Pool`),
        dex: dexNameById.get(dexId) || dexId || 'Solana DEX',
        priceUsd,
        reserveUsd,
        volume24hUsd,
      });
    }

    return pools.sort((x, y) => y.reserveUsd - x.reserveUsd);
  });

  const bestPool = data[0] ?? null;

  // Identify the worst active thin pool (sane outlier guard: within 2x of reference)
  const comparable = data.filter((p) => {
    if (p.reserveUsd < 500) return false;
    if (referenceUsd > 0 && (p.priceUsd > referenceUsd * 2 || p.priceUsd < referenceUsd * 0.5)) {
      return false;
    }
    return true;
  });

  let worstPool: AssetDexPool | null = null;
  for (const pool of comparable) {
    if (!worstPool || pool.priceUsd > worstPool.priceUsd) {
      worstPool = pool;
    }
  }

  return {
    pools: data,
    bestPool,
    worstPool,
    cached,
  };
}

export async function getAssetHistory365d(
  coinId: string
): Promise<{ prices: Array<[number, number]>; cached: boolean; updatedAt: number }> {
  const { baseUrl, headers } = getCoreBaseAndHeaders();
  const key = `slice:history365:${coinId.toLowerCase()}`;

  const { data, cached, updatedAt } = await getCachedOrFetch(key, 600_000, async () => {
    const payload = await fetchJson<{ prices?: Array<[number, number]> }>(
      `${baseUrl}/coins/${encodeURIComponent(coinId)}/market_chart?vs_currency=usd&days=365`,
      headers
    );

    const rows = (payload.prices || [])
      .filter(
        (pair): pair is [number, number] =>
          Array.isArray(pair) &&
          pair.length >= 2 &&
          Number.isFinite(pair[0]) &&
          Number.isFinite(pair[1]) &&
          pair[1] > 0
      )
      .sort((a, b) => a[0] - b[0]);

    return rows;
  });

  return { prices: data, cached, updatedAt };
}
