import { computePoolImpactPct, TradeSide } from '@/lib/math/fairPrice';

export interface IssuerCandidate {
  id: string;
  symbol: string;
  name: string;
  issuer: string;
  mint: string;
  decimals: number;
  priceUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
}

export interface EvaluatedIssuer extends IssuerCandidate {
  eligible: boolean;
  skippedReason: string | null;
  estimatedImpactPct: number;
  effectivePriceUsd: number;
  spreadVsRefPct: number;
}

export interface BestIssuerSelection {
  best: EvaluatedIssuer | null;
  issuers: EvaluatedIssuer[];
  eligibleCount: number;
  skippedCount: number;
  savedPerUnitVsNextUsd: number;
  savedPerUnitVsWorstUsd: number;
  savedOnOrderVsWorstUsd: number;
  comparisonNote: string | null;
}

const MIN_SAFE_RESERVE_USD = 20_000;

export function selectBestIssuer(params: {
  side: TradeSide;
  orderUsd: number;
  referenceUsd: number;
  candidates: IssuerCandidate[];
  minReserveUsd?: number;
}): BestIssuerSelection {
  const side: TradeSide = params.side === 'sell' ? 'sell' : 'buy';
  const orderUsd = Math.max(0, Number.isFinite(params.orderUsd) ? params.orderUsd : 0);
  const referenceUsd =
    Number.isFinite(params.referenceUsd) && params.referenceUsd > 0 ? params.referenceUsd : 0;
  const minReserveUsd = params.minReserveUsd ?? MIN_SAFE_RESERVE_USD;

  if (!Array.isArray(params.candidates) || params.candidates.length === 0) {
    return {
      best: null,
      issuers: [],
      eligibleCount: 0,
      skippedCount: 0,
      savedPerUnitVsNextUsd: 0,
      savedPerUnitVsWorstUsd: 0,
      savedOnOrderVsWorstUsd: 0,
      comparisonNote: null,
    };
  }

  const evaluated: EvaluatedIssuer[] = params.candidates.map((cand) => {
    const price = Number.isFinite(cand.priceUsd) ? cand.priceUsd : 0;
    const reserve = Number.isFinite(cand.reserveUsd) ? cand.reserveUsd : 0;

    if (price <= 0 || reserve <= 0) {
      return {
        ...cand,
        priceUsd: price,
        reserveUsd: reserve,
        eligible: false,
        skippedReason: 'No active Solana trading pool',
        estimatedImpactPct: 100,
        effectivePriceUsd: price,
        spreadVsRefPct: 0,
      };
    }

    // Filter out tokens tracking a different unit scale (for example 1-gram gold vs 1-oz gold)
    if (referenceUsd > 0 && (price < referenceUsd * 0.55 || price > referenceUsd * 1.65)) {
      return {
        ...cand,
        priceUsd: price,
        reserveUsd: reserve,
        eligible: false,
        skippedReason: 'Different unit size than reference asset',
        estimatedImpactPct: 0,
        effectivePriceUsd: price,
        spreadVsRefPct: ((price - referenceUsd) / referenceUsd) * 100,
      };
    }

    const impactPct = computePoolImpactPct(orderUsd, reserve);
    if (reserve < minReserveUsd || reserve < orderUsd * 4) {
      return {
        ...cand,
        priceUsd: price,
        reserveUsd: reserve,
        eligible: false,
        skippedReason: 'Too little pool depth for safe pricing',
        estimatedImpactPct: impactPct,
        effectivePriceUsd:
          side === 'sell'
            ? price * Math.max(0.05, 1 - impactPct / 100)
            : price * (1 + impactPct / 100),
        spreadVsRefPct: referenceUsd > 0 ? ((price - referenceUsd) / referenceUsd) * 100 : 0,
      };
    }

    const effectivePriceUsd =
      side === 'sell'
        ? price * Math.max(0.05, 1 - impactPct / 100)
        : price * (1 + impactPct / 100);

    const spreadVsRefPct =
      referenceUsd > 0
        ? side === 'sell'
          ? ((referenceUsd - effectivePriceUsd) / referenceUsd) * 100
          : ((effectivePriceUsd - referenceUsd) / referenceUsd) * 100
        : 0;

    return {
      ...cand,
      priceUsd: price,
      reserveUsd: reserve,
      eligible: true,
      skippedReason: null,
      estimatedImpactPct: Number(impactPct.toFixed(3)),
      effectivePriceUsd,
      spreadVsRefPct: Number(spreadVsRefPct.toFixed(3)),
    };
  });

  const eligible = evaluated.filter((item) => item.eligible);
  eligible.sort((a, b) =>
    side === 'sell'
      ? b.effectivePriceUsd - a.effectivePriceUsd
      : a.effectivePriceUsd - b.effectivePriceUsd
  );

  const ineligible = evaluated.filter((item) => !item.eligible);
  const ordered = [...eligible, ...ineligible];
  const best = eligible[0] ?? null;

  let savedPerUnitVsNextUsd = 0;
  let savedPerUnitVsWorstUsd = 0;
  let savedOnOrderVsWorstUsd = 0;
  let comparisonNote: string | null = null;

  if (best && eligible.length >= 2) {
    const nextBest = eligible[1];
    const worstEligible = eligible[eligible.length - 1];
    savedPerUnitVsNextUsd = Math.max(
      0,
      side === 'sell'
        ? best.effectivePriceUsd - nextBest.effectivePriceUsd
        : nextBest.effectivePriceUsd - best.effectivePriceUsd
    );
    savedPerUnitVsWorstUsd = Math.max(
      0,
      side === 'sell'
        ? best.effectivePriceUsd - worstEligible.effectivePriceUsd
        : worstEligible.effectivePriceUsd - best.effectivePriceUsd
    );

    if (orderUsd > 0 && best.effectivePriceUsd > 0 && worstEligible.effectivePriceUsd > 0) {
      const pctAdvantage =
        side === 'sell'
          ? (best.effectivePriceUsd - worstEligible.effectivePriceUsd) / best.effectivePriceUsd
          : (worstEligible.effectivePriceUsd - best.effectivePriceUsd) / worstEligible.effectivePriceUsd;
      savedOnOrderVsWorstUsd = Math.max(0, pctAdvantage * orderUsd);
    }

    if (savedPerUnitVsNextUsd >= 0.01) {
      comparisonNote =
        side === 'sell'
          ? `Best payout: ${best.issuer} (${best.symbol}) beats ${nextBest.issuer} across ${eligible.length} Solana issuers`
          : `Best price: ${best.issuer} (${best.symbol}) beats ${nextBest.issuer} across ${eligible.length} Solana issuers`;
    } else {
      comparisonNote = `Matched across ${eligible.length} Solana issuers, routed through ${best.issuer} (${best.symbol})`;
    }
  } else if (best && ineligible.length > 0) {
    comparisonNote = `Picked ${best.issuer} (${best.symbol}) and skipped ${ineligible.length} thin or inactive ${
      ineligible.length === 1 ? 'issuer' : 'issuers'
    }`;
  } else if (best) {
    comparisonNote = `Live price checked via ${best.issuer} (${best.symbol})`;
  }

  return {
    best,
    issuers: ordered,
    eligibleCount: eligible.length,
    skippedCount: ineligible.length,
    savedPerUnitVsNextUsd: Number(savedPerUnitVsNextUsd.toFixed(4)),
    savedPerUnitVsWorstUsd: Number(savedPerUnitVsWorstUsd.toFixed(4)),
    savedOnOrderVsWorstUsd: Number(savedOnOrderVsWorstUsd.toFixed(4)),
    comparisonNote,
  };
}
