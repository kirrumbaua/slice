import { NextRequest, NextResponse } from 'next/server';
import { CurrencyCode, getAssetBySymbol, isCurrencyCode } from '@/lib/assets';
import { getAssetPools, getAssetsSnapshot } from '@/lib/coingecko';
import { extractRouteLabels, getJupiterQuote, getPayMintAndRawAmount } from '@/lib/jupiter';
import { computePoolImpactPct, evaluateFairPrice } from '@/lib/math/fairPrice';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const symbolParam = (searchParams.get('symbol') || 'NVDAx').trim();
    const currencyRaw = (searchParams.get('currency') || 'PHP').trim().toUpperCase();
    const payWithRaw = (searchParams.get('payWith') || 'USDC').trim().toUpperCase();
    const amountLocalRaw = Number(searchParams.get('amountLocal') || '2500');

    const asset = getAssetBySymbol(symbolParam);
    if (!asset) {
      return NextResponse.json(
        { error: 'Unsupported asset symbol. Choose one of the 8 supported Slice assets.' },
        { status: 400 }
      );
    }

    const currency: CurrencyCode = isCurrencyCode(currencyRaw) ? currencyRaw : 'PHP';
    const payWith: 'USDC' | 'SOL' = payWithRaw === 'SOL' ? 'SOL' : 'USDC';

    if (!Number.isFinite(amountLocalRaw) || amountLocalRaw <= 0) {
      return NextResponse.json(
        { error: 'Please enter a positive local currency amount.' },
        { status: 400 }
      );
    }

    const snapshot = await getAssetsSnapshot();
    const liveAsset = snapshot.assets.find((a) => a.symbol === asset.symbol);
    const fxRate = snapshot.fxRates[currency] || 1;
    const referenceUsd = liveAsset?.priceUsd || 0;
    const amountUsd = amountLocalRaw / fxRate;

    const { inputMint, amountRaw, inputHuman } = getPayMintAndRawAmount(
      amountUsd,
      payWith,
      snapshot.solUsd
    );

    const [poolsResult, jupResult] = await Promise.all([
      getAssetPools(asset.symbol, asset.mint, referenceUsd).catch(() => ({
        pools: [],
        bestPool: null,
        worstPool: null,
        cached: false,
      })),
      getJupiterQuote({
        inputMint,
        outputMint: asset.mint,
        amountRaw,
        slippageBps: 100,
      }).catch(() => null),
    ]);

    const bestPool = poolsResult.bestPool;
    const worstPool = poolsResult.worstPool;
    const bestPoolTvlUsd = bestPool?.reserveUsd ?? 0;

    let sharesOut = 0;
    let effectiveExecutionUsd = referenceUsd;
    let jupiterPriceImpactPct = 0;
    let jupiterRouteLabels: string[] = [];
    let quoteSource: 'jupiter_live' | 'pool_model' = 'pool_model';

    if (jupResult && jupResult.quote.outAmount) {
      const outRaw = Number(jupResult.quote.outAmount);
      if (Number.isFinite(outRaw) && outRaw > 0) {
        sharesOut = outRaw / Math.pow(10, asset.decimals);
        effectiveExecutionUsd = amountUsd / sharesOut;
        jupiterPriceImpactPct = Number(jupResult.quote.priceImpactPct || 0) * 100;
        jupiterRouteLabels = extractRouteLabels(jupResult.quote);
        quoteSource = 'jupiter_live';
      }
    }

    if (sharesOut <= 0) {
      const basePrice = bestPool?.priceUsd || referenceUsd || 1;
      const modeledImpactPct = computePoolImpactPct(amountUsd, bestPoolTvlUsd);
      effectiveExecutionUsd = basePrice * (1 + modeledImpactPct / 100);
      sharesOut = effectiveExecutionUsd > 0 ? amountUsd / effectiveExecutionUsd : 0;
      jupiterPriceImpactPct = modeledImpactPct;
      jupiterRouteLabels = bestPool ? [bestPool.dex] : ['Solana DEX'];
      quoteSource = 'pool_model';
    }

    const effectiveReferenceUsd = referenceUsd > 0 ? referenceUsd : effectiveExecutionUsd;
    const verdict = evaluateFairPrice({
      amountUsd,
      referenceUsd: effectiveReferenceUsd,
      effectiveExecutionUsd,
      bestPoolTvlUsd,
      worstPoolPriceUsd: worstPool?.priceUsd,
      worstPoolTvlUsd: worstPool?.reserveUsd,
      isRegularHours: snapshot.marketHours.isRegularHours,
      bankWireFeeUsd: 25,
    });

    const recommendedSafeSplitLocal =
      verdict.recommendedSafeSplitUsd !== null
        ? Number((verdict.recommendedSafeSplitUsd * fxRate).toFixed(currency === 'JPY' ? 0 : 2))
        : null;

    // Typical Solana priority + base signature fee (~0.00001 SOL)
    const estimatedNetworkFeeUsd = 0.00001 * (snapshot.solUsd || 100);
    const estimatedNetworkFeeLocal = estimatedNetworkFeeUsd * fxRate;

    return NextResponse.json({
      symbol: asset.symbol,
      name: asset.name,
      mint: asset.mint,
      currency,
      fxRate,
      payWith,
      inputHuman,
      amountLocal: amountLocalRaw,
      amountUsd: Number(amountUsd.toFixed(2)),
      sharesOut,
      referenceUsd: effectiveReferenceUsd,
      referenceLocal: effectiveReferenceUsd * fxRate,
      effectiveExecutionUsd,
      effectiveExecutionLocal: effectiveExecutionUsd * fxRate,
      quoteSource,
      jupiterPriceImpactPct: Number(jupiterPriceImpactPct.toFixed(3)),
      jupiterRouteLabels,
      estimatedNetworkFeeUsd,
      estimatedNetworkFeeLocal,
      marketHours: snapshot.marketHours,
      verdict: {
        ...verdict,
        extraCostLocal: verdict.extraCostUsd * fxRate,
        savedVsBankWireLocal: verdict.savedVsBankWireUsd * fxRate,
        savedVsWorstPoolLocal: verdict.savedVsWorstPoolUsd * fxRate,
        recommendedSafeSplitLocal,
      },
      proof: {
        poolsCompared: poolsResult.pools.length,
        bestPool,
        worstPool:
          worstPool && bestPool && worstPool.address !== bestPool.address ? worstPool : null,
        topPools: poolsResult.pools.slice(0, 4),
      },
      updatedAt: Date.now(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to compute Fair Price Shield quote right now.',
      },
      { status: 502 }
    );
  }
}
