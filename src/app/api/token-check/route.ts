import { PublicKey } from '@solana/web3.js';
import { NextRequest, NextResponse } from 'next/server';
import { KNOWN_RWA_MINTS } from '@/lib/assets';
import { getTokenSafetyRaw } from '@/lib/coingecko';
import { evaluateTokenSafety } from '@/lib/math/tokenSafety';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const mintRaw = (searchParams.get('mint') || '').trim();
    const amountUsdRaw = Number(searchParams.get('amountUsd') || '50');
    const regulatedParam = searchParams.get('regulated');

    try {
      new PublicKey(mintRaw);
    } catch {
      return NextResponse.json({ error: 'Invalid Solana token address.' }, { status: 400 });
    }

    const orderUsd = Number.isFinite(amountUsdRaw) && amountUsdRaw > 0 ? amountUsdRaw : 50;
    const isRegulatedAsset =
      regulatedParam === 'true' || KNOWN_RWA_MINTS.has(mintRaw);

    const raw = await getTokenSafetyRaw(mintRaw, orderUsd, isRegulatedAsset);
    const verdict = evaluateTokenSafety(raw.input);

    return NextResponse.json(
      {
        mint: mintRaw,
        ...verdict,
        reserveUsd: raw.reserveUsd,
        holdersCount: raw.holdersCount,
        topPoolName: raw.topPoolName,
        updatedAt: Date.now(),
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=45, stale-while-revalidate=90',
          'Vercel-CDN-Cache-Control': 'public, s-maxage=45, stale-while-revalidate=90',
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to complete safety check right now.',
      },
      { status: 502 }
    );
  }
}
