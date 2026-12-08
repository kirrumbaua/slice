import { CATALOG_ASSETS, CurrencyCode, KNOWN_RWA_MINTS, SliceAsset, USDC_MINT } from '@/lib/assets';
import { getCachedOrFetch } from '@/lib/cache';
import { computeMarketHours, MarketHoursInfo } from '@/lib/math/fairPrice';
import { IssuerCandidate } from '@/lib/math/issuerRouter';
import { TokenSafetyInput } from '@/lib/math/tokenSafety';
import { WalletBalanceItem } from '@/lib/math/walletDigest';

export type CoinGeckoTier = 'PRO' | 'DEMO' | 'PUBLIC';

export interface LiveAssetQuote extends SliceAsset {
  priceUsd: number;
  change24hPct: number;
  volume24hUsd: number;
  imageUrl: string | null;
  isCustomSearch?: boolean;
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
  poolCreatedAt?: string | null;
}

export interface AssetPoolsResult {
  pools: AssetDexPool[];
  bestPool: AssetDexPool | null;
  worstPool: AssetDexPool | null;
  cached: boolean;
}

export interface RwaIssuersSnapshot {
  rwaId: string;
  referenceUsd: number;
  candidates: IssuerCandidate[];
  cached: boolean;
}

export interface SearchTokenItem {
  mint: string;
  symbol: string;
  name: string;
  decimals: number;
  coingeckoId: string | null;
  rwaId?: string;
  priceUsd: number;
  change24hPct: number;
  reserveUsd: number;
  volume24hUsd: number;
  imageUrl: string | null;
  isCurated: boolean;
  isRegulatedAsset: boolean;
  category: string;
  unitLabel: 'share' | 'oz' | 'coin';
}

export interface CoinGeckoWalletSummary {
  items: WalletBalanceItem[];
  usdcBalance: number;
  solBalance: number;
  realizedPnlUsd: number;
  unrealizedPnlUsd: number;
  hasData: boolean;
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

async function fetchOnchainJson<T>(
  pathAndQuery: string,
  allowPublicFallback = true
): Promise<T> {
  const primary = getOnchainBaseAndHeaders(false);
  try {
    return await fetchJson<T>(`${primary.baseUrl}${pathAndQuery}`, primary.headers);
  } catch (err) {
    if (allowPublicFallback && primary.baseUrl.includes('pro-api.coingecko.com')) {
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
  const idsParam = Array.from(new Set(CATALOG_ASSETS.map((a) => a.coingeckoId))).join(',');

  const [marketsResult, fxResult] = await Promise.all([
    getCachedOrFetch('slice:markets:catalog', 60_000, async () => {
      const rows = await fetchJson<CoinGeckoMarketRow[]>(
        `${baseUrl}/coins/markets?vs_currency=usd&ids=${encodeURIComponent(
          idsParam
        )}&order=market_cap_desc&per_page=50&page=1&sparkline=false`,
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

  const assets: LiveAssetQuote[] = CATALOG_ASSETS.map((asset) => {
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

export async function getRwaSolanaIssuers(rwaId: string): Promise<RwaIssuersSnapshot> {
  const cleanId = rwaId.trim().toLowerCase();
  const key = `slice:rwa_issuers:${cleanId}`;
  const { baseUrl, headers } = getCoreBaseAndHeaders();

  const { data, cached } = await getCachedOrFetch(key, 60_000, async () => {
    const rwa = await fetchJson<{
      tokenized_market_data?: { current_price?: number };
      tokens?: Array<{
        id?: string;
        symbol?: string;
        name?: string;
        platforms?: Record<string, string>;
        issuer_details?: { name?: string };
      }>;
    }>(
      `${baseUrl}/rwas/${encodeURIComponent(cleanId)}?tokens=true&tokenized_market_data=true`,
      headers
    );

    const referenceUsd = toNum(rwa.tokenized_market_data?.current_price, 0);
    const solTokens = (rwa.tokens || [])
      .filter((t) => Boolean(t.platforms?.solana))
      .map((t) => ({
        id: String(t.id || ''),
        symbol: String(t.symbol || '').toUpperCase(),
        name: String(t.name || t.symbol || 'Token'),
        issuer: String(t.issuer_details?.name || 'Solana Issuer'),
        mint: String(t.platforms?.solana || '').trim(),
      }))
      .filter((t) => t.mint.length >= 30);

    if (solTokens.length === 0) {
      return { referenceUsd, candidates: [] as IssuerCandidate[] };
    }

    const mintsParam = Array.from(new Set(solTokens.map((t) => t.mint))).join(',');
    const multiPayload = await fetchOnchainJson<{
      data?: Array<{
        id?: string;
        attributes?: {
          address?: string;
          symbol?: string;
          name?: string;
          decimals?: number;
          price_usd?: string | number | null;
          total_reserve_in_usd?: string | number | null;
          volume_usd?: { h24?: string | number | null };
        };
      }>;
    }>(`/networks/solana/tokens/multi/${encodeURIComponent(mintsParam)}`).catch(() => ({
      data: [],
    }));

    const onchainByMint = new Map<
      string,
      {
        symbol?: string;
        decimals: number;
        priceUsd: number;
        reserveUsd: number;
        volume24hUsd: number;
      }
    >();

    for (const item of multiPayload.data || []) {
      const a = item.attributes;
      const addr = String(a?.address || stripSolanaPrefix(item.id)).trim();
      if (!addr) continue;
      onchainByMint.set(addr, {
        symbol: a?.symbol ? String(a.symbol) : undefined,
        decimals: toNum(a?.decimals, 8),
        priceUsd: toNum(a?.price_usd, 0),
        reserveUsd: toNum(a?.total_reserve_in_usd, 0),
        volume24hUsd: toNum(a?.volume_usd?.h24, 0),
      });
    }

    const candidates: IssuerCandidate[] = solTokens.map((t) => {
      const live = onchainByMint.get(t.mint);
      return {
        id: t.id,
        symbol: live?.symbol || t.symbol,
        name: t.name,
        issuer: t.issuer,
        mint: t.mint,
        decimals: live?.decimals ?? 8,
        priceUsd: live?.priceUsd ?? 0,
        reserveUsd: live?.reserveUsd ?? 0,
        volume24hUsd: live?.volume24hUsd ?? 0,
      };
    });

    return { referenceUsd, candidates };
  });

  return {
    rwaId: cleanId,
    referenceUsd: data.referenceUsd,
    candidates: data.candidates,
    cached,
  };
}

export async function getAssetPools(
  symbol: string,
  mint: string,
  referenceUsd = 0
): Promise<AssetPoolsResult> {
  const key = `slice:pools:${mint}`;
  const { data, cached } = await getCachedOrFetch(key, 60_000, async () => {
    const payload = await fetchOnchainJson<{
      data?: RawPoolItem[];
      included?: RawIncludedItem[];
    }>(
      `/networks/solana/tokens/${encodeURIComponent(
        mint
      )}/pools?include=base_token,quote_token,dex&page=1`
    ).catch(async () => {
      return fetchOnchainJson<{
        data?: RawPoolItem[];
        included?: RawIncludedItem[];
      }>(
        `/search/pools?query=${encodeURIComponent(
          symbol
        )}&network=solana&include=base_token,quote_token,dex&page=1`
      );
    });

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
        poolCreatedAt: typeof a.pool_created_at === 'string' ? a.pool_created_at : null,
      });
    }

    return pools.sort((x, y) => y.reserveUsd - x.reserveUsd);
  });

  const bestPool = data[0] ?? null;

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

export async function searchSolanaTokens(query: string): Promise<SearchTokenItem[]> {
  const cleaned = query.trim();
  if (cleaned.length < 2) return [];

  const key = `slice:search:${cleaned.toLowerCase()}`;
  const { data } = await getCachedOrFetch(key, 45_000, async () => {
    const results: SearchTokenItem[] = [];
    const seenMints = new Set<string>();

    // 1. Direct base58 Solana mint lookup if query looks like an address
    const looksLikeMint = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(cleaned);
    if (looksLikeMint) {
      try {
        const direct = await fetchOnchainJson<{
          data?: {
            attributes?: {
              address?: string;
              name?: string;
              symbol?: string;
              decimals?: number;
              image_url?: string;
              coingecko_coin_id?: string | null;
              price_usd?: string | number | null;
              total_reserve_in_usd?: string | number | null;
              volume_usd?: { h24?: string | number | null };
            };
          };
        }>(`/networks/solana/tokens/${encodeURIComponent(cleaned)}`);
        const a = direct.data?.attributes;
        if (a?.address) {
          seenMints.add(a.address);
          results.push({
            mint: a.address,
            symbol: String(a.symbol || 'TOKEN'),
            name: String(a.name || a.symbol || 'Solana Token'),
            decimals: toNum(a.decimals, 6),
            coingeckoId: a.coingecko_coin_id ? String(a.coingecko_coin_id) : null,
            priceUsd: toNum(a.price_usd, 0),
            change24hPct: 0,
            reserveUsd: toNum(a.total_reserve_in_usd, 0),
            volume24hUsd: toNum(a.volume_usd?.h24, 0),
            imageUrl: cleanImageUrl(a.image_url),
            isCurated: false,
            isRegulatedAsset: KNOWN_RWA_MINTS.has(a.address),
            category: KNOWN_RWA_MINTS.has(a.address) ? 'Real-World Asset' : 'Solana Coin',
            unitLabel: KNOWN_RWA_MINTS.has(a.address) ? 'share' : 'coin',
          });
        }
      } catch {
        // Fall through to pool search
      }
    }

    // 2. CoinGecko Onchain Pool Search on Solana
    try {
      const payload = await fetchOnchainJson<{
        data?: RawPoolItem[];
        included?: RawIncludedItem[];
      }>(
        `/search/pools?query=${encodeURIComponent(
          cleaned
        )}&network=solana&include=base_token,quote_token&page=1`
      );

      const tokenById = new Map<string, Record<string, unknown>>();
      for (const item of payload.included || []) {
        if (item.type === 'token' && item.attributes) {
          tokenById.set(item.id, item.attributes);
        }
      }

      const byMint = new Map<string, SearchTokenItem>();
      for (const pool of payload.data || []) {
        const a = pool.attributes || {};
        const reserveUsd = toNum(a.reserve_in_usd, 0);
        if (reserveUsd < 500) continue;

        const baseId = pool.relationships?.base_token?.data?.id || '';
        const baseAttrs = tokenById.get(baseId);
        const baseMint = String(baseAttrs?.address || stripSolanaPrefix(baseId)).trim();
        if (!baseMint || baseMint === USDC_MINT || seenMints.has(baseMint)) continue;

        const priceUsd = toNum(a.base_token_price_usd, 0);
        if (priceUsd <= 0) continue;

        const pctObj = (a.price_change_percentage as Record<string, unknown>) || {};
        const volObj = (a.volume_usd as Record<string, unknown>) || {};
        const prev = byMint.get(baseMint);
        if (prev && prev.reserveUsd >= reserveUsd) continue;

        byMint.set(baseMint, {
          mint: baseMint,
          symbol: String(baseAttrs?.symbol || 'TOKEN'),
          name: String(baseAttrs?.name || baseAttrs?.symbol || 'Solana Coin'),
          decimals: toNum(baseAttrs?.decimals, 6),
          coingeckoId: baseAttrs?.coingecko_coin_id ? String(baseAttrs.coingecko_coin_id) : null,
          priceUsd,
          change24hPct: toNum(pctObj.h24, 0),
          reserveUsd,
          volume24hUsd: toNum(volObj.h24, 0),
          imageUrl: cleanImageUrl(baseAttrs?.image_url),
          isCurated: false,
          isRegulatedAsset: KNOWN_RWA_MINTS.has(baseMint),
          category: KNOWN_RWA_MINTS.has(baseMint) ? 'Real-World Asset' : 'Solana Coin',
          unitLabel: KNOWN_RWA_MINTS.has(baseMint) ? 'share' : 'coin',
        });
      }

      const sorted = Array.from(byMint.values()).sort((a, b) => {
        const aVerified = a.coingeckoId ? 1 : 0;
        const bVerified = b.coingeckoId ? 1 : 0;
        if (aVerified !== bVerified) return bVerified - aVerified;
        if (b.volume24hUsd !== a.volume24hUsd) return b.volume24hUsd - a.volume24hUsd;
        return b.reserveUsd - a.reserveUsd;
      });
      for (const item of sorted.slice(0, 8)) {
        results.push(item);
      }
    } catch {
      // Return whatever direct lookup found
    }

    return results.slice(0, 8);
  });

  return data;
}

export async function getTokenSafetyRaw(
  mint: string,
  orderUsd: number,
  isRegulatedAsset: boolean
): Promise<{
  input: TokenSafetyInput;
  priceUsd: number;
  reserveUsd: number;
  holdersCount: number | null;
  topPoolName: string | null;
}> {
  const key = `slice:safety:${mint}`;
  const { data } = await getCachedOrFetch(key, 60_000, async () => {
    const [infoRes, poolsRes, tradesRes] = await Promise.all([
      fetchOnchainJson<{
        data?: {
          attributes?: {
            mint_authority?: string | null;
            freeze_authority?: string | null;
            holders?: {
              count?: number;
              distribution_percentage?: { top_10?: string | number };
            };
          };
        };
      }>(`/networks/solana/tokens/${encodeURIComponent(mint)}/info`).catch(() => null),
      getAssetPools(mint.slice(0, 6), mint, 0).catch(() => ({
        pools: [],
        bestPool: null,
        worstPool: null,
        cached: false,
      })),
      fetchOnchainJson<{
        data?: Array<{ attributes?: { kind?: string } }>;
      }>(`/networks/solana/tokens/${encodeURIComponent(mint)}/trades`, false).catch(() => null),
    ]);

    const infoAttr = infoRes?.data?.attributes;
    const mintAuthRaw = infoAttr?.mint_authority;
    const freezeAuthRaw = infoAttr?.freeze_authority;

    const mintAuthorityEnabled =
      mintAuthRaw === 'yes' ? true : mintAuthRaw === 'no' ? false : null;
    const freezeAuthorityEnabled =
      freezeAuthRaw === 'yes' ? true : freezeAuthRaw === 'no' ? false : null;

    const top10Raw = infoAttr?.holders?.distribution_percentage?.top_10;
    const top10HolderPct =
      top10Raw !== undefined && top10Raw !== null && Number.isFinite(Number(top10Raw))
        ? Number(top10Raw)
        : null;

    const holdersCount =
      typeof infoAttr?.holders?.count === 'number' ? infoAttr.holders.count : null;

    const bestPool = poolsRes.bestPool;
    let poolAgeDays: number | null = null;
    if (bestPool?.poolCreatedAt) {
      const createdMs = Date.parse(bestPool.poolCreatedAt);
      if (Number.isFinite(createdMs)) {
        poolAgeDays = Math.max(0, (Date.now() - createdMs) / 86_400_000);
      }
    }

    let recentBuysCount = 0;
    let recentSellsCount = 0;
    for (const tr of tradesRes?.data || []) {
      const kind = String(tr.attributes?.kind || '').toLowerCase();
      if (kind === 'buy') recentBuysCount += 1;
      else if (kind === 'sell') recentSellsCount += 1;
    }

    return {
      priceUsd: bestPool?.priceUsd ?? 0,
      reserveUsd: bestPool?.reserveUsd ?? 0,
      poolAgeDays,
      mintAuthorityEnabled,
      freezeAuthorityEnabled,
      top10HolderPct,
      holdersCount,
      recentBuysCount,
      recentSellsCount,
      topPoolName: bestPool?.name ?? null,
    };
  });

  return {
    input: {
      orderUsd,
      reserveUsd: data.reserveUsd,
      poolAgeDays: data.poolAgeDays,
      mintAuthorityEnabled: data.mintAuthorityEnabled,
      freezeAuthorityEnabled: data.freezeAuthorityEnabled,
      top10HolderPct: data.top10HolderPct,
      recentBuysCount: data.recentBuysCount,
      recentSellsCount: data.recentSellsCount,
      isRegulatedAsset,
    },
    priceUsd: data.priceUsd,
    reserveUsd: data.reserveUsd,
    holdersCount: data.holdersCount,
    topPoolName: data.topPoolName,
  };
}

export async function getTokenLiveMeta(mint: string): Promise<{
  priceUsd: number;
  decimals: number;
  symbol: string;
  name: string;
  reserveUsd: number;
  coingeckoId: string | null;
  imageUrl: string | null;
} | null> {
  const key = `slice:token_meta:${mint}`;
  const { data } = await getCachedOrFetch(key, 45_000, async () => {
    try {
      const payload = await fetchOnchainJson<{
        data?: {
          attributes?: {
            symbol?: string;
            name?: string;
            decimals?: number;
            price_usd?: string | number | null;
            total_reserve_in_usd?: string | number | null;
            coingecko_coin_id?: string | null;
            image_url?: string | null;
          };
        };
      }>(`/networks/solana/tokens/${encodeURIComponent(mint)}`);
      const a = payload.data?.attributes;
      if (!a) return null;
      return {
        priceUsd: toNum(a.price_usd, 0),
        decimals: toNum(a.decimals, 6),
        symbol: String(a.symbol || 'TOKEN'),
        name: String(a.name || a.symbol || 'Solana Coin'),
        reserveUsd: toNum(a.total_reserve_in_usd, 0),
        coingeckoId: a.coingecko_coin_id ? String(a.coingecko_coin_id) : null,
        imageUrl: cleanImageUrl(a.image_url),
      };
    } catch {
      return null;
    }
  });
  return data;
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

    return (payload.prices || [])
      .filter(
        (pair): pair is [number, number] =>
          Array.isArray(pair) &&
          pair.length >= 2 &&
          Number.isFinite(pair[0]) &&
          Number.isFinite(pair[1]) &&
          pair[1] > 0
      )
      .sort((a, b) => a[0] - b[0]);
  });

  return { prices: data, cached, updatedAt };
}

export async function getTokenOhlcvHistory365d(
  mint: string
): Promise<{ prices: Array<[number, number]>; cached: boolean; updatedAt: number }> {
  const key = `slice:ohlcv365:${mint}`;
  const { data, cached, updatedAt } = await getCachedOrFetch(key, 600_000, async () => {
    const payload = await fetchOnchainJson<{
      data?: { attributes?: { ohlcv_list?: Array<[number, number, number, number, number, number]> } };
    }>(`/networks/solana/tokens/${encodeURIComponent(mint)}/ohlcv/day?limit=365`, false);

    const list = payload.data?.attributes?.ohlcv_list || [];
    return list
      .filter((row) => Array.isArray(row) && row.length >= 5 && Number.isFinite(row[0]) && row[4] > 0)
      .map((row): [number, number] => [row[0] * 1000, Number(row[4])])
      .sort((a, b) => a[0] - b[0]);
  });

  return { prices: data, cached, updatedAt };
}

export async function getCoinGeckoWalletOverview(
  address: string
): Promise<CoinGeckoWalletSummary> {
  const key = `slice:cg_wallet:${address}`;
  const { data } = await getCachedOrFetch(key, 30_000, async () => {
    const [balRes, pnlRes] = await Promise.all([
      fetchOnchainJson<{
        data?: {
          attributes?: {
            balances?: Array<{
              token_address?: string;
              address?: string;
              symbol?: string;
              name?: string;
              balance?: string | number | null;
              price_usd?: string | number | null;
              value_usd?: string | number | null;
              decimals?: number;
              logo_url?: string | null;
              image_url?: string | null;
              token_type?: string;
            }>;
          };
        };
      }>(`/wallets/${encodeURIComponent(address)}/balances?networks=solana&per_page=50`, false).catch(
        () => null
      ),
      fetchOnchainJson<{
        data?: {
          attributes?: {
            total_realized_pnl_usd?: number;
            total_unrealized_pnl_usd?: number;
          };
        };
      }>(`/wallets/${encodeURIComponent(address)}/pnl?networks=solana`, false).catch(() => null),
    ]);

    const rawBalances = balRes?.data?.attributes?.balances || [];
    const items: WalletBalanceItem[] = [];
    let usdcBalance = 0;
    let solBalance = 0;

    for (const row of rawBalances) {
      const symbol = String(row.symbol || '').trim();
      const name = String(row.name || symbol || 'Token').trim();
      const bal = toNum(row.balance, 0);
      const priceUsd = toNum(row.price_usd, 0);
      const valueUsd = toNum(row.value_usd, bal * priceUsd);
      const mint = String(row.token_address || row.address || '').trim();

      if (bal <= 0) continue;

      if (mint === USDC_MINT || symbol.toUpperCase() === 'USDC') {
        usdcBalance += bal;
        continue;
      }

      const isNativeSol =
        row.token_type === 'native' ||
        symbol.toUpperCase() === 'SOL' ||
        mint === 'So11111111111111111111111111111111111111112';

      if (isNativeSol) {
        solBalance += bal;
      }

      const matchedCatalog = CATALOG_ASSETS.find(
        (c) =>
          (mint && c.mint === mint) ||
          c.symbol.toLowerCase() === symbol.toLowerCase()
      );
      const isRwa =
        (mint && KNOWN_RWA_MINTS.has(mint)) ||
        (matchedCatalog ? matchedCatalog.explorerGroup !== 'crypto' : false) ||
        /xstock|ondo|gold|treasury/i.test(name);

      items.push({
        mint: mint || matchedCatalog?.mint || symbol,
        symbol: matchedCatalog?.symbol || symbol || 'TOKEN',
        name: matchedCatalog?.name || name,
        balance: bal,
        priceUsd,
        valueUsd,
        decimals: toNum(row.decimals, matchedCatalog?.decimals ?? 6),
        change24hPct: 0,
        imageUrl: cleanImageUrl(row.logo_url || row.image_url),
        group: isRwa ? 'rwa' : 'crypto',
      });
    }

    return {
      items,
      usdcBalance,
      solBalance,
      realizedPnlUsd: toNum(pnlRes?.data?.attributes?.total_realized_pnl_usd, 0),
      unrealizedPnlUsd: toNum(pnlRes?.data?.attributes?.total_unrealized_pnl_usd, 0),
      hasData: rawBalances.length > 0,
    };
  });

  return data;
}
