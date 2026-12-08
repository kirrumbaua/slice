import { PublicKey } from '@solana/web3.js';
import { NextRequest, NextResponse } from 'next/server';
import { getAssetHistory365d, getTokenOhlcvHistory365d } from '@/lib/coingecko';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = (searchParams.get('id') || '').trim();
    const mint = (searchParams.get('mint') || '').trim();

    if (!id && !mint) {
      return NextResponse.json({ error: 'Missing asset id or mint.' }, { status: 400 });
    }

    if (id) {
      try {
        const res = await getAssetHistory365d(id);
        if (res.prices.length >= 2) {
          return NextResponse.json(
            { id, prices: res.prices, cached: res.cached, updatedAt: res.updatedAt },
            {
              headers: {
                'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
                'Vercel-CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
              },
            }
          );
        }
      } catch {
        if (!mint) throw new Error('Unable to load price history right now.');
      }
    }

    if (mint) {
      try {
        new PublicKey(mint);
      } catch {
        return NextResponse.json({ error: 'Invalid Solana mint address.' }, { status: 400 });
      }
      const res = await getTokenOhlcvHistory365d(mint);
      return NextResponse.json(
        { mint, prices: res.prices, cached: res.cached, updatedAt: res.updatedAt },
        {
          headers: {
            'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
            'Vercel-CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
          },
        }
      );
    }

    return NextResponse.json({ prices: [] }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'Unable to load historical price chart right now.',
      },
      { status: 502 }
    );
  }
}
