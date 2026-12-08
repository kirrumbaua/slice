import { PublicKey } from '@solana/web3.js';
import { NextRequest, NextResponse } from 'next/server';
import {
  CurrencyCode,
  getAssetByMint,
  getAssetBySymbol,
  isCurrencyCode,
  SOL_MINT,
  USDC_MINT,
} from '@/lib/assets';
import {
  getAssetPools,
  getAssetsSnapshot,
  getRwaSolanaIssuers,
  getTokenLiveMeta,
} from '@/lib/coingecko';
import {
  CustomPayTokenSpec,
  extractRouteLabels,
  getJupiterQuote,
  getPayMintAndRawAmount,
  getSellRawAmount,
  getSettlementMint,
} from '@/lib/jupiter';
import { computePoolImpactPct, evaluateFairPrice, TradeSide } from '@/lib/math/fairPrice';
import { selectBestIssuer } from '@/lib/math/issuerRouter';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const sideRaw = (searchParams.get('side') || 'buy').trim().toLowerCase();
    const side: TradeSide = sideRaw === 'sell' ? 'sell' : 'buy';
    const symbolParam = (searchParams.get('symbol') || '').trim();
    const mintParam = (searchParams.get('mint') || '').trim();
    const nameParam = (searchParams.get('name') || '').trim();
    const decimalsParam = Number(searchParams.get('decimals') || '');
    const currencyRaw = (searchParams.get('currency') || 'USD').trim().toUpperCase();
    const payWithRaw = (searchParams.get('payWith') || 'USDC').trim();
    const payMintParam = (searchParams.get('payMint') || '').trim();
    const payDecimalsParam = Number(searchParams.get('payDecimals') || '');
    const payPriceUsdParam = Number(searchParams.get('payPriceUsd') || '');
    const amountLocalRaw = Number(searchParams.get('amountLocal') || '0');
    const sharesRaw = Number(searchParams.get('shares') || '0');

    const curatedAsset =
      (symbolParam ? getAssetBySymbol(symbolParam) : undefined) ||
      (mintParam ? getAssetByMint(mintParam) : undefined);

    if (!curatedAsset && !mintParam) {
      return NextResponse.json(
        { error: 'Choose an asset or provide a valid Solana token address.' },
        { status: 400 }
      );
    }

    if (!curatedAsset && mintParam) {
      try {
        new PublicKey(mintParam);
      } catch {
        return NextResponse.json(
          { error: 'Please provide a valid Solana token address.' },
          { status: 400 }
        );
      }
    }

    const currency: CurrencyCode = isCurrencyCode(currencyRaw) ? currencyRaw : 'USD';

    if (side === 'buy' && (!Number.isFinite(amountLocalRaw) || amountLocalRaw <= 0)) {
      return NextResponse.json(
        { error: 'Please enter a positive local currency amount.' },
        { status: 400 }
      );
    }

    if (side === 'sell' && (!Number.isFinite(sharesRaw) || sharesRaw <= 0)) {
      return NextResponse.json(
        { error: 'Please enter a positive amount to sell.' },
        { status: 400 }
      );
    }

    const snapshot = await getAssetsSnapshot();
    const fxRate = snapshot.fxRates[currency] || 1;
    const solUsd = snapshot.solUsd > 0 ? snapshot.solUsd : 0;

    let targetMint = curatedAsset?.mint || mintParam;
    let targetSymbol = curatedAsset?.symbol || symbolParam || 'TOKEN';
    let targetName = curatedAsset?.name || nameParam || targetSymbol;
    let targetDecimals =
      curatedAsset?.decimals ??
      (Number.isFinite(decimalsParam) && decimalsParam > 0 ? decimalsParam : 6);
    const liveCurated = curatedAsset
      ? snapshot.assets.find((a) => a.symbol === curatedAsset.symbol)
      : undefined;
    let referenceUsd = liveCurated?.priceUsd || 0;
    const rwaId = curatedAsset?.rwaId;

    // Fetch live metadata for arbitrary searched Solana tokens
    if (!curatedAsset && targetMint) {
      const meta = await getTokenLiveMeta(targetMint);
      if (meta) {
        if (!symbolParam) targetSymbol = meta.symbol;
        if (!nameParam) targetName = meta.name;
        if (!Number.isFinite(decimalsParam) || decimalsParam <= 0) {
          targetDecimals = meta.decimals;
        }
        if (meta.priceUsd > 0) referenceUsd = meta.priceUsd;
      }
    }

    // Multi-Issuer Best-Price Match for RWAs via CoinGecko /rwas/{id}
    const approxOrderUsd =
      side === 'sell'
        ? referenceUsd > 0
          ? sharesRaw * referenceUsd
          : 50
        : amountLocalRaw / fxRate;

    let issuerMatch: {
      rwaId: string;
      pickedIssuer: string;
      pickedSymbol: string;
      pickedMint: string;
      eligibleCount: number;
      skippedCount: number;
      savedPerUnitVsNextLocal: number;
      savedPerUnitVsWorstLocal: number;
      savedOnOrderVsWorstLocal: number;
      comparisonNote: string | null;
      issuers: Array<{
        symbol: string;
        name: string;
        issuer: string;
        mint: string;
        priceLocal: number;
        effectivePriceLocal: number;
        reserveUsd: number;
        eligible: boolean;
        skippedReason: string | null;
        isBest: boolean;
      }>;
    } | null = null;

    if (rwaId) {
      try {
        const rwaSnapshot = await getRwaSolanaIssuers(rwaId);
        const rwaRefUsd = rwaSnapshot.referenceUsd > 0 ? rwaSnapshot.referenceUsd : referenceUsd;
        const selection = selectBestIssuer({
          side,
          orderUsd: approxOrderUsd,
          referenceUsd: rwaRefUsd,
          candidates: rwaSnapshot.candidates,
        });

        if (rwaRefUsd > 0) {
          referenceUsd = rwaRefUsd;
        }

        if (selection.best) {
          // Route buy quotes automatically through the cheapest safe Solana issuer
          if (side === 'buy') {
            targetMint = selection.best.mint;
            targetDecimals = selection.best.decimals;
          }
          issuerMatch = {
            rwaId,
            pickedIssuer: selection.best.issuer,
            pickedSymbol: selection.best.symbol,
            pickedMint: selection.best.mint,
            eligibleCount: selection.eligibleCount,
            skippedCount: selection.skippedCount,
            savedPerUnitVsNextLocal: Number((selection.savedPerUnitVsNextUsd * fxRate).toFixed(2)),
            savedPerUnitVsWorstLocal: Number(
              (selection.savedPerUnitVsWorstUsd * fxRate).toFixed(2)
            ),
            savedOnOrderVsWorstLocal: Number(
              (selection.savedOnOrderVsWorstUsd * fxRate).toFixed(2)
            ),
            comparisonNote: selection.comparisonNote,
            issuers: selection.issuers.map((item) => ({
              symbol: item.symbol,
              name: item.name,
              issuer: item.issuer,
              mint: item.mint,
              priceLocal: item.priceUsd * fxRate,
              effectivePriceLocal: item.effectivePriceUsd * fxRate,
              reserveUsd: item.reserveUsd,
              eligible: item.eligible,
              skippedReason: item.skippedReason,
              isBest: item.mint === selection.best?.mint,
            })),
          };
        }
      } catch {
        // Fall back cleanly to default mint if /rwas/{id} is temporarily busy
      }
    }

    // Resolve payment token (USDC, SOL, or any liquid token held in user's wallet)
    let effectivePayWith = payWithRaw.toUpperCase() || 'USDC';
    let customPayToken: CustomPayTokenSpec | null = null;

    if (
      side === 'buy' &&
      payMintParam &&
      payMintParam !== USDC_MINT &&
      payMintParam !== SOL_MINT &&
      payMintParam !== targetMint &&
      Number.isFinite(payDecimalsParam) &&
      Number.isFinite(payPriceUsdParam) &&
      payPriceUsdParam > 0
    ) {
      customPayToken = {
        mint: payMintParam,
        decimals: payDecimalsParam,
        priceUsd: payPriceUsdParam,
        symbol: effectivePayWith,
      };
    }

    // Prevent swapping SOL into SOL
    if (targetMint === SOL_MINT && effectivePayWith === 'SOL') {
      effectivePayWith = 'USDC';
      customPayToken = null;
    }

    let inputMint: string;
    let outputMint: string;
    let amountRaw: string;
    let inputHuman = 0;
    let amountUsd = 0;
    let amountLocal = 0;
    let sharesIn = 0;

    if (side === 'sell') {
      const sellAmt = getSellRawAmount(sharesRaw, targetDecimals);
      const settle = getSettlementMint(effectivePayWith);
      inputMint = targetMint;
      outputMint = settle.outputMint;
      amountRaw = sellAmt.amountRaw;
      sharesIn = sellAmt.sharesClean;
      inputHuman = sharesIn;
      amountUsd = referenceUsd > 0 ? sharesIn * referenceUsd : 0;
      amountLocal = amountUsd * fxRate;
    } else {
      amountLocal = amountLocalRaw;
      amountUsd = amountLocalRaw / fxRate;
      const buyAmt = getPayMintAndRawAmount(
        amountUsd,
        effectivePayWith,
        solUsd > 0 ? solUsd : 100,
        customPayToken
      );
      inputMint = buyAmt.inputMint;
      outputMint = targetMint;
      amountRaw = buyAmt.amountRaw;
      inputHuman = buyAmt.inputHuman;
    }

    const [poolsResult, jupResult] = await Promise.all([
      getAssetPools(targetSymbol, targetMint, referenceUsd).catch(() => ({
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
      const settle = getSettlementMint(effectivePayWith);
      if (jupResult && jupResult.quote.outAmount) {
        const outRaw = Number(jupResult.quote.outAmount);
        if (Number.isFinite(outRaw) && outRaw > 0) {
          receiveAssetAmount = outRaw / Math.pow(10, settle.outputDecimals);
          receiveUsd =
            effectivePayWith === 'SOL' && solUsd > 0
              ? receiveAssetAmount * solUsd
              : receiveAssetAmount;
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
        receiveAssetAmount =
          effectivePayWith === 'SOL' && solUsd > 0 ? receiveUsd / solUsd : receiveUsd;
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
          sharesOut = outRaw / Math.pow(10, targetDecimals);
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

    const isEquityHoursRelevant =
      Boolean(curatedAsset && (curatedAsset.explorerGroup === 'stocks' || curatedAsset.category === 'Index ETF'));
    const effectiveReferenceUsd = referenceUsd > 0 ? referenceUsd : effectiveExecutionUsd;
    const verdict = evaluateFairPrice({
      side,
      amountUsd,
      referenceUsd: effectiveReferenceUsd,
      effectiveExecutionUsd,
      bestPoolTvlUsd,
      worstPoolPriceUsd: worstPool?.priceUsd,
      worstPoolTvlUsd: worstPool?.reserveUsd,
      isRegularHours: isEquityHoursRelevant ? snapshot.marketHours.isRegularHours : true,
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

    const estimatedNetworkFeeUsd = 0.00001 * (solUsd > 0 ? solUsd : 60);
    const estimatedNetworkFeeLocal = estimatedNetworkFeeUsd * fxRate;

    return NextResponse.json(
      {
        side,
        symbol: targetSymbol,
        name: targetName,
        mint: targetMint,
        decimals: targetDecimals,
        currency,
        fxRate,
        payWith: effectivePayWith,
        payMint: inputMint,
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
        isEquityHoursRelevant,
        issuerMatch,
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
            : 'Unable to check fair price right now.',
      },
      { status: 502 }
    );
  }
}
