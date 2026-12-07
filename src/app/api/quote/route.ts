import { NextRequest, NextResponse } from 'next/server';
import { CurrencyCode, getAssetBySymbol, isCurrencyCode } from '@/lib/assets';
import { getAssetPools, getAssetsSnapshot } from '@/lib/coingecko';
import {
  extractRouteLabels,
  getJupiterQuote,
  getPayMintAndRawAmount,
  getSellRawAmount,
  getSettlementMint,
} from '@/lib/jupiter';
import { computePoolImpactPct, evaluateFairPrice, TradeSide } from '@/lib/math/fairPrice';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const sideRaw = (searchParams.get('side') || 'buy').trim().toLowerCase();
    const side: TradeSide = sideRaw === 'sell' ? 'sell' : 'buy';
    const symbolParam = (searchParams.get('symbol') || 'NVDAx').trim();
    const currencyRaw = (searchParams.get('currency') || 'USD').trim().toUpperCase();
    const payWithRaw = (searchParams.get('payWith') || 'USDC').trim().toUpperCase();
    const amountLocalRaw = Number(searchParams.get('amountLocal') || '0');
    const sharesRaw = Number(searchParams.get('shares') || '0');

    const asset = getAssetBySymbol(symbolParam);
    if (!asset) {
      return NextResponse.json(
        { error: 'Unsupported asset symbol. Choose one of the 8 supported Slice assets.' },
        { status: 400 }
      );
    }

    const currency: CurrencyCode = isCurrencyCode(currencyRaw) ? currencyRaw : 'USD';
    const payWith: 'USDC' | 'SOL' = payWithRaw === 'SOL' ? 'SOL' : 'USDC';

    if (side === 'buy' && (!Number.isFinite(amountLocalRaw) || amountLocalRaw <= 0)) {
      return NextResponse.json(
        { error: 'Please enter a positive local currency amount.' },
        { status: 400 }
      );
    }

    if (side === 'sell' && (!Number.isFinite(sharesRaw) || sharesRaw <= 0)) {
      return NextResponse.json(
        { error: 'Please enter a positive share amount to sell.' },
        { status: 400 }
      );
    }

    const snapshot = await getAssetsSnapshot();
    const liveAsset = snapshot.assets.find((a) => a.symbol === asset.symbol);
    const fxRate = snapshot.fxRates[currency] || 1;
    const solUsd = snapshot.solUsd > 0 ? snapshot.solUsd : 100;
    const referenceUsd = liveAsset?.priceUsd || 0;

    let inputMint: string;
    let outputMint: string;
    let amountRaw: string;
    let inputHuman = 0;
    let amountUsd = 0;
    let amountLocal = 0;
    let sharesIn = 0;

    if (side === 'sell') {
      const sellAmt = getSellRawAmount(sharesRaw, asset.decimals);
      const settle = getSettlementMint(payWith);
      inputMint = asset.mint;
      outputMint = settle.outputMint;
      amountRaw = sellAmt.amountRaw;
      sharesIn = sellAmt.sharesClean;
      inputHuman = sharesIn;
      amountUsd = referenceUsd > 0 ? sharesIn * referenceUsd : 0;
      amountLocal = amountUsd * fxRate;
    } else {
      amountLocal = amountLocalRaw;
      amountUsd = amountLocalRaw / fxRate;
      const buyAmt = getPayMintAndRawAmount(amountUsd, payWith, solUsd);
      inputMint = buyAmt.inputMint;
      outputMint = asset.mint;
      amountRaw = buyAmt.amountRaw;
      inputHuman = buyAmt.inputHuman;
    }

    const [poolsResult, jupResult] = await Promise.all([
      getAssetPools(asset.symbol, asset.mint, referenceUsd).catch(() => ({
        pools: [],
        bestPool: null,
        worstPool: null,
        cached: false,
      })),
      getJupiterQuote({
        inputMint,
        outputMint,
        amountRaw,
        slippageBps: 100,
      }).catch(() => null),
    ]);

    const bestPool = poolsResult.bestPool;
    const worstPool = poolsResult.worstPool;
    const bestPoolTvlUsd = bestPool?.reserveUsd ?? 0;

    let sharesOut = 0;
    let receiveAssetAmount = 0;
    let receiveUsd = 0;
    let effectiveExecutionUsd = referenceUsd;
    let jupiterPriceImpactPct = 0;
    let jupiterRouteLabels: string[] = [];
    let quoteSource: 'jupiter_live' | 'pool_model' = 'pool_model';

    if (side === 'sell') {
      const settle = getSettlementMint(payWith);
      if (jupResult && jupResult.quote.outAmount) {
        const outRaw = Number(jupResult.quote.outAmount);
        if (Number.isFinite(outRaw) && outRaw > 0) {
          receiveAssetAmount = outRaw / Math.pow(10, settle.outputDecimals);
          receiveUsd = payWith === 'SOL' ? receiveAssetAmount * solUsd : receiveAssetAmount;
          effectiveExecutionUsd = sharesIn > 0 ? receiveUsd / sharesIn : referenceUsd;
          jupiterPriceImpactPct = Number(jupResult.quote.priceImpactPct || 0) * 100;
          jupiterRouteLabels = extractRouteLabels(jupResult.quote);
          quoteSource = 'jupiter_live';
        }
      }

      if (receiveAssetAmount <= 0) {
        const basePrice = bestPool?.priceUsd || referenceUsd || 1;
        const notionalUsd = sharesIn * basePrice;
        const modeledImpactPct = computePoolImpactPct(notionalUsd, bestPoolTvlUsd);
        effectiveExecutionUsd = basePrice * Math.max(0.05, 1 - modeledImpactPct / 100);
        receiveUsd = sharesIn * effectiveExecutionUsd;
        receiveAssetAmount = payWith === 'SOL' ? receiveUsd / solUsd : receiveUsd;
        jupiterPriceImpactPct = modeledImpactPct;
        jupiterRouteLabels = bestPool ? [bestPool.dex] : ['Solana DEX'];
        quoteSource = 'pool_model';
      }

      if (amountUsd <= 0) {
        amountUsd = receiveUsd;
        amountLocal = receiveUsd * fxRate;
      }
      sharesOut = sharesIn;
    } else {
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
      receiveAssetAmount = sharesOut;
      receiveUsd = amountUsd;
    }

    const effectiveReferenceUsd = referenceUsd > 0 ? referenceUsd : effectiveExecutionUsd;
    const verdict = evaluateFairPrice({
      side,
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
    const recommendedSafeSplitShares =
      side === 'sell' && verdict.recommendedSafeSplitUsd !== null && effectiveReferenceUsd > 0
        ? Number((verdict.recommendedSafeSplitUsd / effectiveReferenceUsd).toFixed(4))
        : null;

    const estimatedNetworkFeeUsd = 0.00001 * solUsd;
    const estimatedNetworkFeeLocal = estimatedNetworkFeeUsd * fxRate;

    return NextResponse.json(
      {
        side,
        symbol: asset.symbol,
        name: asset.name,
        mint: asset.mint,
        currency,
        fxRate,
        payWith,
        inputHuman,
        amountLocal,
        amountUsd: Number(amountUsd.toFixed(2)),
        sharesIn,
        sharesOut,
        receiveAssetAmount,
        receiveUsd: Number(receiveUsd.toFixed(2)),
        receiveLocal: receiveUsd * fxRate,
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
          recommendedSafeSplitShares,
        },
        proof: {
          poolsCompared: poolsResult.pools.length,
          bestPool,
          worstPool:
            worstPool && bestPool && worstPool.address !== bestPool.address ? worstPool : null,
          topPools: poolsResult.pools.slice(0, 4),
        },
        updatedAt: Date.now(),
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=15, stale-while-revalidate=45',
          'Vercel-CDN-Cache-Control': 'public, s-maxage=15, stale-while-revalidate=45',
        },
      }
    );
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
