import { NextRequest, NextResponse } from 'next/server';
import { getAssetById } from '@/lib/assets';
import { getAssetHistory365d } from '@/lib/coingecko';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const id = (searchParams.get('id') || 'nvidia-xstock').trim();
  const asset = getAssetById(id);

  if (!asset) {
    return NextResponse.json(
      { error: 'Unknown asset id. Choose one of the 8 supported Slice assets.' },
      { status: 400 }
    );
  }

  try {
    const { prices, cached, updatedAt } = await getAssetHistory365d(asset.coingeckoId);
    return NextResponse.json(
      {
        id: asset.coingeckoId,
        symbol: asset.symbol,
        name: asset.name,
        cached,
        updatedAt,
        pointCount: prices.length,
        prices,
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
          'Vercel-CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to load 365-day market history from CoinGecko right now.',
      },
      { status: 502 }
    );
  }
}
