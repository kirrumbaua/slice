import { PublicKey } from '@solana/web3.js';
import { NextRequest, NextResponse } from 'next/server';
import { getAssetBySymbol } from '@/lib/assets';
import { getAssetsSnapshot } from '@/lib/coingecko';
import { buildJupiterSwap, getJupiterQuote, getPayMintAndRawAmount } from '@/lib/jupiter';
import { SOLANA_ACTIONS_HEADERS } from '@/lib/solanaActions';

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: SOLANA_ACTIONS_HEADERS,
  });
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ symbol: string }> }
) {
  const { symbol } = await context.params;
  const asset = getAssetBySymbol(symbol || '');

  if (!asset) {
    return NextResponse.json(
      { error: 'Unknown asset symbol. Use NVDAx, SPCXx, AAPLx, TSLAx, SPYx, QQQx, GOOGLx, or GLDx.' },
      { status: 400, headers: SOLANA_ACTIONS_HEADERS }
    );
  }

  const { searchParams, origin } = new URL(req.url);
  const amountUsdParam = searchParams.get('amountUsd');
  let amountUsd = 25;
  if (amountUsdParam !== null) {
    const parsed = Number(amountUsdParam);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 100_000) {
      return NextResponse.json(
        { error: 'amountUsd must be a positive number up to 100000.' },
        { status: 400, headers: SOLANA_ACTIONS_HEADERS }
      );
    }
    amountUsd = parsed;
  }

  let livePriceText = '';
  let iconUrl = `${origin}/slice-blink-icon.svg`;
  try {
    const snapshot = await getAssetsSnapshot();
    const live = snapshot.assets.find((a) => a.symbol === asset.symbol);
    if (live?.priceUsd) {
      livePriceText = ` Live CoinGecko price: $${live.priceUsd.toFixed(2)}.`;
    }
    if (live?.imageUrl) {
      iconUrl = live.imageUrl;
    }
  } catch {
    // Keep clean Blink metadata even if upstream is slow
  }

  const baseHref = `/api/actions/buy/${asset.symbol}`;
  const payload = {
    type: 'action',
    icon: iconUrl,
    title: `Buy a slice of ${asset.name} (${asset.symbol})`,
    description: `Swap USDC into fractional ${asset.name} on Solana via Jupiter, checked against live CoinGecko fair pricing.${livePriceText}`,
    label: `Buy $${amountUsd} of ${asset.name}`,
    links: {
      actions: [
        {
          type: 'transaction',
          label: 'Buy $10',
          href: `${baseHref}?amountUsd=10`,
        },
        {
          type: 'transaction',
          label: 'Buy $25',
          href: `${baseHref}?amountUsd=25`,
        },
        {
          type: 'transaction',
          label: 'Buy $50',
          href: `${baseHref}?amountUsd=50`,
        },
        {
          type: 'transaction',
          label: 'Custom USD',
          href: `${baseHref}?amountUsd={amount}`,
          parameters: [
            {
              name: 'amount',
              label: 'Amount in USDC (e.g. 20)',
              required: true,
            },
          ],
        },
      ],
    },
  };

  return NextResponse.json(payload, {
    status: 200,
    headers: SOLANA_ACTIONS_HEADERS,
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ symbol: string }> }
) {
  const { symbol } = await context.params;
  const asset = getAssetBySymbol(symbol || '');

  if (!asset) {
    return NextResponse.json(
      { error: 'Unknown asset symbol.' },
      { status: 400, headers: SOLANA_ACTIONS_HEADERS }
    );
  }

  const { searchParams } = new URL(req.url);
  const amountUsd = Number(searchParams.get('amountUsd') || '25');
  if (!Number.isFinite(amountUsd) || amountUsd <= 0 || amountUsd > 100_000) {
    return NextResponse.json(
      { error: 'amountUsd must be greater than 0 and at most 100000.' },
      { status: 400, headers: SOLANA_ACTIONS_HEADERS }
    );
  }

  const body = (await req.json().catch(() => ({}))) as { account?: string };
  let accountPubkey: PublicKey;
  try {
    accountPubkey = new PublicKey((body.account || '').trim());
  } catch {
    return NextResponse.json(
      { error: 'Valid Solana account public key is required in request body.' },
      { status: 400, headers: SOLANA_ACTIONS_HEADERS }
    );
  }

  try {
    const { inputMint, amountRaw } = getPayMintAndRawAmount(amountUsd, 'USDC', 100);
    const { quote } = await getJupiterQuote({
      inputMint,
      outputMint: asset.mint,
      amountRaw,
      slippageBps: 100,
    });

    const swap = await buildJupiterSwap({
      quote,
      userPublicKey: accountPubkey.toBase58(),
    });

    if (!swap.swapTransaction) {
      return NextResponse.json(
        { error: 'Jupiter could not assemble a swap transaction for this route right now.' },
        { status: 502, headers: SOLANA_ACTIONS_HEADERS }
      );
    }

    const sharesOut = Number(quote.outAmount || 0) / Math.pow(10, asset.decimals);
    return NextResponse.json(
      {
        type: 'transaction',
        transaction: swap.swapTransaction,
        message: `Swap $${amountUsd.toFixed(2)} USDC for ~${sharesOut.toFixed(4)} ${asset.symbol} (${asset.name}) via Slice and Jupiter.`,
      },
      {
        status: 200,
        headers: SOLANA_ACTIONS_HEADERS,
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to route Solana Blink transaction right now.',
      },
      { status: 502, headers: SOLANA_ACTIONS_HEADERS }
    );
  }
}
