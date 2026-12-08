import SliceApp from '@/components/SliceApp';
import { CATALOG_ASSETS } from '@/lib/assets';
import { AssetsSnapshot, getActiveCoinGeckoTier, getAssetsSnapshot } from '@/lib/coingecko';
import { computeMarketHours } from '@/lib/math/fairPrice';

export const dynamic = 'force-dynamic';

function buildFallbackSnapshot(): AssetsSnapshot {
  return {
    tier: getActiveCoinGeckoTier(),
    assets: CATALOG_ASSETS.map((asset) => ({
      ...asset,
      priceUsd: 0,
      change24hPct: 0,
      volume24hUsd: 0,
      imageUrl: null,
    })),
    fxRates: {
      PHP: 58.5,
      USD: 1,
      EUR: 0.94,
      INR: 84.5,
      BRL: 5.9,
      NGN: 1620,
      JPY: 151,
      SGD: 1.34,
    },
    solUsd: 0,
    marketHours: computeMarketHours(),
    updatedAt: Date.now(),
  };
}

export default async function HomePage() {
  let initialSnapshot: AssetsSnapshot;
  try {
    initialSnapshot = await getAssetsSnapshot();
  } catch {
    initialSnapshot = buildFallbackSnapshot();
  }

  return <SliceApp initialSnapshot={initialSnapshot} />;
}
