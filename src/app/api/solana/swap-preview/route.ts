import { PublicKey } from '@solana/web3.js';
import { NextRequest, NextResponse } from 'next/server';
import { CurrencyCode, getAssetBySymbol, isCurrencyCode } from '@/lib/assets';
import { getAssetsSnapshot } from '@/lib/coingecko';
import {
  buildJupiterSwap,
  extractRouteLabels,
  FALLBACK_SIM_WALLET,
  getJupiterQuote,
  getPayMintAndRawAmount,
} from '@/lib/jupiter';

interface SwapPreviewBody {
  symbol?: string;
  amountLocal?: number;
  currency?: string;
  payWith?: string;
  userPublicKey?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as SwapPreviewBody;
    const asset = getAssetBySymbol((body.symbol || 'NVDAx').trim());
    if (!asset) {
      return NextResponse.json({ error: 'Unsupported asset symbol.' }, { status: 400 });
    }

    const currencyRaw = (body.currency || 'PHP').trim().toUpperCase();
    const currency: CurrencyCode = isCurrencyCode(currencyRaw) ? currencyRaw : 'PHP';
    const payWith: 'USDC' | 'SOL' =
      (body.payWith || 'USDC').trim().toUpperCase() === 'SOL' ? 'SOL' : 'USDC';
    const amountLocal = Number(body.amountLocal || 0);

    if (!Number.isFinite(amountLocal) || amountLocal <= 0) {
      return NextResponse.json({ error: 'Amount must be greater than zero.' }, { status: 400 });
    }

    let userPublicKey = FALLBACK_SIM_WALLET;
    if (body.userPublicKey && body.userPublicKey.trim()) {
      try {
        userPublicKey = new PublicKey(body.userPublicKey.trim()).toBase58();
      } catch {
        return NextResponse.json(
          { error: 'Connected Solana wallet address is invalid.' },
          { status: 400 }
        );
      }
    }

    const snapshot = await getAssetsSnapshot();
    const fxRate = snapshot.fxRates[currency] || 1;
    const amountUsd = amountLocal / fxRate;
    const { inputMint, amountRaw } = getPayMintAndRawAmount(amountUsd, payWith, snapshot.solUsd);

    const { quote } = await getJupiterQuote({
      inputMint,
      outputMint: asset.mint,
      amountRaw,
      slippageBps: 100,
    });

    const routeLabels = extractRouteLabels(quote);
    const sharesOut = Number(quote.outAmount || 0) / Math.pow(10, asset.decimals);
    const effectiveExecutionUsd = sharesOut > 0 ? amountUsd / sharesOut : 0;

    let swapData;
    try {
      swapData = await buildJupiterSwap({ quote, userPublicKey });
    } catch (swapErr) {
      return NextResponse.json({
        quoted: true,
        txBuilt: false,
        simulatedFor: userPublicKey,
        symbol: asset.symbol,
        name: asset.name,
        sharesOut,
        effectiveExecutionUsd,
        routeLabels,
        priceImpactPct: Number(quote.priceImpactPct || 0) * 100,
        note:
          swapErr instanceof Error
            ? swapErr.message
            : 'Quote verified, but transaction simulation is temporarily busy.',
      });
    }

    const rawTx = swapData.swapTransaction || '';
    const txBytes = rawTx ? Buffer.from(rawTx, 'base64').length : 0;
    const priorityLamports = Number(swapData.prioritizationFeeLamports || 0);
    const totalLamports = 5_000 + Math.max(0, priorityLamports);
    const networkFeeSol = totalLamports / 1_000_000_000;
    const networkFeeUsd = networkFeeSol * (snapshot.solUsd || 100);
    const networkFeeLocal = networkFeeUsd * fxRate;

    return NextResponse.json({
      quoted: true,
      txBuilt: Boolean(rawTx),
      simulatedFor: userPublicKey,
      isDemoWallet: userPublicKey === FALLBACK_SIM_WALLET,
      symbol: asset.symbol,
      name: asset.name,
      currency,
      payWith,
      sharesOut,
      effectiveExecutionUsd,
      priceImpactPct: Number(quote.priceImpactPct || 0) * 100,
      routeLabels,
      txBytes,
      computeUnitLimit: swapData.computeUnitLimit ?? null,
      prioritizationFeeLamports: priorityLamports,
      networkFeeSol,
      networkFeeUsd,
      networkFeeLocal,
      lastValidBlockHeight: swapData.lastValidBlockHeight ?? null,
      simulationSlot: swapData.simulationSlot ?? null,
      transactionVersion: swapData.transactionVersion ?? 'v0',
      simulationError: swapData.simulationError ?? null,
      swapTransaction: rawTx,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to preview Solana route right now. Try a smaller amount or retry.',
      },
      { status: 502 }
    );
  }
}
