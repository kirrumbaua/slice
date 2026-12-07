import { NextResponse } from 'next/server';
import { getAssetsSnapshot } from '@/lib/coingecko';

export async function GET() {
  try {
    const snapshot = await getAssetsSnapshot();
    return NextResponse.json(snapshot, {
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
        'Vercel-CDN-Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
      },
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to load live asset prices from CoinGecko right now.',
      },
      { status: 502 }
    );
  }
}
