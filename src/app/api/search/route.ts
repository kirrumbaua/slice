import { NextRequest, NextResponse } from 'next/server';
import { getAssetsSnapshot, searchSolanaTokens, SearchTokenItem } from '@/lib/coingecko';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get('q') || '').trim();
    if (q.length < 2) {
      return NextResponse.json({ results: [] }, { status: 200 });
    }

    const qLower = q.toLowerCase();
    const [snapshot, onchainHits] = await Promise.all([
      getAssetsSnapshot().catch(() => null),
      searchSolanaTokens(q).catch(() => [] as SearchTokenItem[]),
    ]);

    const results: SearchTokenItem[] = [];
    const seenMints = new Set<string>();

    // 1. Curated catalog matches first (stocks, treasuries, gold, core crypto)
    if (snapshot) {
      for (const asset of snapshot.assets) {
        const hay = `${asset.name} ${asset.symbol} ${asset.category} ${asset.shortDesc} ${asset.mint}`.toLowerCase();
        if (!hay.includes(qLower)) continue;
        seenMints.add(asset.mint);
        results.push({
          mint: asset.mint,
          symbol: asset.symbol,
          name: asset.name,
          decimals: asset.decimals,
          coingeckoId: asset.coingeckoId,
          rwaId: asset.rwaId,
          priceUsd: asset.priceUsd,
          change24hPct: asset.change24hPct,
          reserveUsd: 1_000_000,
          volume24hUsd: asset.volume24hUsd,
          imageUrl: asset.imageUrl,
          isCurated: true,
          isRegulatedAsset: asset.isRegulatedAsset,
          category: asset.category,
          unitLabel: asset.unitLabel,
        });
      }
    }

    // 2. Live CoinGecko Onchain Solana search matches
    for (const hit of onchainHits) {
      if (seenMints.has(hit.mint)) continue;
      seenMints.add(hit.mint);
      results.push(hit);
    }

    return NextResponse.json(
      { results: results.slice(0, 10) },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
          'Vercel-CDN-Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        results: [],
        error: err instanceof Error ? err.message : 'Unable to search Solana tokens right now.',
      },
      { status: 502 }
    );
  }
}
