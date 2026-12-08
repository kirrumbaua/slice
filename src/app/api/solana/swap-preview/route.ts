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
import { getAssetsSnapshot } from '@/lib/coingecko';
import {
  buildJupiterSwap,
  CustomPayTokenSpec,
  extractRouteLabels,
  FALLBACK_SIM_WALLET,
  getJupiterQuote,
  getPayMintAndRawAmount,
  getSellRawAmount,
  getSettlementMint,
} from '@/lib/jupiter';
import { TradeSide } from '@/lib/math/fairPrice';

interface SwapBuildBody {
  side?: string;
  symbol?: string;
  name?: string;
  outputMint?: string;
  outputDecimals?: number;
  amountLocal?: number;
  shares?: number;
  currency?: string;
  payWith?: string;
  payMint?: string;
  payDecimals?: number;
  payPriceUsd?: number;
  userPublicKey?: string;
  slippageBps?: number;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as SwapBuildBody;
    const side: TradeSide = (body.side || 'buy').trim().toLowerCase() === 'sell' ? 'sell' : 'buy';

    const curated =
      (body.symbol ? getAssetBySymbol(body.symbol.trim()) : undefined) ||
      (body.outputMint ? getAssetByMint(body.outputMint.trim()) : undefined);

    let targetMint = (body.outputMint || curated?.mint || '').trim();
    if (!targetMint) {
      return NextResponse.json({ error: 'Choose an asset before previewing an order.' }, { status: 400 });
    }
    try {
      targetMint = new PublicKey(targetMint).toBase58();
    } catch {
      return NextResponse.json({ error: 'Invalid asset token address.' }, { status: 400 });
    }

    const targetDecimals =
      typeof body.outputDecimals === 'number' && Number.isFinite(body.outputDecimals)
        ? body.outputDecimals
        : curated?.decimals ?? 8;
    const targetSymbol = (body.symbol || curated?.symbol || 'TOKEN').trim();
    const targetName = (body.name || curated?.name || targetSymbol).trim();

    const currencyRaw = (body.currency || 'USD').trim().toUpperCase();
    const currency: CurrencyCode = isCurrencyCode(currencyRaw) ? currencyRaw : 'USD';
    let payWith = (body.payWith || 'USDC').trim().toUpperCase();
    const amountLocal = Number(body.amountLocal || 0);
    const shares = Number(body.shares || 0);
    const slippageBps = Math.min(500, Math.max(25, Math.round(Number(body.slippageBps || 100))));

    if (side === 'buy' && (!Number.isFinite(amountLocal) || amountLocal <= 0)) {
      return NextResponse.json({ error: 'Amount must be greater than zero.' }, { status: 400 });
    }
    if (side === 'sell' && (!Number.isFinite(shares) || shares <= 0)) {
      return NextResponse.json({ error: 'Share amount must be greater than zero.' }, { status: 400 });
    }

    let userPublicKey = FALLBACK_SIM_WALLET;
    let hasConnectedWallet = false;
    if (body.userPublicKey && body.userPublicKey.trim()) {
      try {
        userPublicKey = new PublicKey(body.userPublicKey.trim()).toBase58();
        hasConnectedWallet = true;
      } catch {
        return NextResponse.json(
          { error: 'Connected Solana wallet address is invalid.' },
          { status: 400 }
        );
      }
    }

    const snapshot = await getAssetsSnapshot();
    const fxRate = snapshot.fxRates[currency] || 1;
    const solUsd = snapshot.solUsd > 0 ? snapshot.solUsd : 60;

    let customPayToken: CustomPayTokenSpec | null = null;
    if (
      side === 'buy' &&
      body.payMint &&
      body.payMint !== USDC_MINT &&
      body.payMint !== SOL_MINT &&
      body.payMint !== targetMint &&
      typeof body.payDecimals === 'number' &&
      typeof body.payPriceUsd === 'number' &&
      body.payPriceUsd > 0
    ) {
      customPayToken = {
        mint: body.payMint.trim(),
        decimals: body.payDecimals,
        priceUsd: body.payPriceUsd,
        symbol: payWith,
      };
    }

    if (targetMint === SOL_MINT && payWith === 'SOL') {
      payWith = 'USDC';
      customPayToken = null;
    }

    let inputMint: string;
    let outputMint: string;
    let amountRaw: string;
    let amountUsd = 0;
    let sharesIn = 0;

    if (side === 'sell') {
      const sellAmt = getSellRawAmount(shares, targetDecimals);
      const settle = getSettlementMint(payWith);
      inputMint = targetMint;
      outputMint = settle.outputMint;
      amountRaw = sellAmt.amountRaw;
      sharesIn = sellAmt.sharesClean;
    } else {
      amountUsd = amountLocal / fxRate;
      const buyAmt = getPayMintAndRawAmount(amountUsd, payWith, solUsd, customPayToken);
      inputMint = buyAmt.inputMint;
      outputMint = targetMint;
      amountRaw = buyAmt.amountRaw;
    }

    const { quote } = await getJupiterQuote({
      inputMint,
      outputMint,
      amountRaw,
      slippageBps,
    });

    const routeLabels = extractRouteLabels(quote);
    let sharesOut = 0;
    let receiveAssetAmount = 0;
    let receiveUsd = 0;
    let effectiveExecutionUsd = 0;

    if (side === 'sell') {
      const settle = getSettlementMint(payWith);
      receiveAssetAmount = Number(quote.outAmount || 0) / Math.pow(10, settle.outputDecimals);
      receiveUsd = payWith === 'SOL' ? receiveAssetAmount * solUsd : receiveAssetAmount;
      effectiveExecutionUsd = sharesIn > 0 ? receiveUsd / sharesIn : 0;
      sharesOut = sharesIn;
    } else {
      sharesOut = Number(quote.outAmount || 0) / Math.pow(10, targetDecimals);
      effectiveExecutionUsd = sharesOut > 0 ? amountUsd / sharesOut : 0;
      receiveAssetAmount = sharesOut;
      receiveUsd = amountUsd;
    }

    let swapData;
    try {
      swapData = await buildJupiterSwap({ quote, userPublicKey });
    } catch (swapErr) {
      return NextResponse.json(
        {
          side,
          quoted: true,
          txBuilt: false,
          simulatedFor: userPublicKey,
          hasConnectedWallet,
          symbol: targetSymbol,
          name: targetName,
          currency,
          payWith,
          sharesIn,
          sharesOut,
          receiveAssetAmount,
          receiveUsd,
          receiveLocal: receiveUsd * fxRate,
          effectiveExecutionUsd,
          routeLabels,
          priceImpactPct: Number(quote.priceImpactPct || 0) * 100,
          note:
            swapErr instanceof Error
              ? swapErr.message
              : 'Live price confirmed, but order assembly is temporarily busy.',
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const rawTx = swapData.swapTransaction || '';
    const txBytes = rawTx ? Buffer.from(rawTx, 'base64').length : 0;
    const priorityLamports = Number(swapData.prioritizationFeeLamports || 0);
    const totalLamports = 5_000 + Math.max(0, priorityLamports);
    const networkFeeSol = totalLamports / 1_000_000_000;
    const networkFeeUsd = networkFeeSol * solUsd;
    const networkFeeLocal = networkFeeUsd * fxRate;

    return NextResponse.json(
      {
        side,
        quoted: true,
        txBuilt: Boolean(rawTx),
        simulatedFor: userPublicKey,
        hasConnectedWallet,
        symbol: targetSymbol,
        name: targetName,
        currency,
        payWith,
        sharesIn,
        sharesOut,
        receiveAssetAmount,
        receiveUsd,
        receiveLocal: receiveUsd * fxRate,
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
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to prepare your order right now. Try a smaller amount or retry.',
      },
      { status: 502, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
