export type MarketHoursStatus = 'open' | 'pre_market' | 'after_hours' | 'weekend';

export interface MarketHoursInfo {
  status: MarketHoursStatus;
  label: string;
  nextChangeText: string;
  isRegularHours: boolean;
}

export type FairPriceStatus = 'fair' | 'caution' | 'overpriced';

export interface FairPriceInput {
  amountUsd: number;
  referenceUsd: number;
  effectiveExecutionUsd: number;
  bestPoolTvlUsd: number;
  worstPoolPriceUsd?: number;
  worstPoolTvlUsd?: number;
  isRegularHours: boolean;
  bankWireFeeUsd?: number;
}

export interface FairPriceVerdict {
  status: FairPriceStatus;
  headline: string;
  summary: string;
  spreadPct: number;
  extraCostUsd: number;
  savedVsBankWireUsd: number;
  savedVsWorstPoolUsd: number;
  thinPoolTrapPct: number;
  recommendedSafeSplitUsd: number | null;
}

const NYSE_OPEN_MIN = 9 * 60 + 30; // 09:30 ET
const NYSE_CLOSE_MIN = 16 * 60; // 16:00 ET
const MINUTES_PER_DAY = 24 * 60;

const NY_PARTS_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function formatDurationHm(totalMinutes: number): string {
  const safe = Math.max(1, Math.round(totalMinutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function computeMarketHours(nowUtc: Date = new Date()): MarketHoursInfo {
  const parts = NY_PARTS_FORMATTER.formatToParts(nowUtc);
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const hourRaw = Number(parts.find((p) => p.type === 'hour')?.value ?? '0');
  const minuteRaw = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const hour = hourRaw === 24 ? 0 : hourRaw;
  const minsOfDay = hour * 60 + minuteRaw;

  const isSatOrSun = weekday === 'Sat' || weekday === 'Sun';
  const isFridayAfterClose = weekday === 'Fri' && minsOfDay >= NYSE_CLOSE_MIN;

  if (isSatOrSun || isFridayAfterClose) {
    return {
      status: 'weekend',
      label: 'Weekend',
      nextChangeText: 'Opens Mon 9:30 AM ET',
      isRegularHours: false,
    };
  }

  if (minsOfDay >= NYSE_OPEN_MIN && minsOfDay < NYSE_CLOSE_MIN) {
    const minsToClose = NYSE_CLOSE_MIN - minsOfDay;
    return {
      status: 'open',
      label: 'Wall Street Open',
      nextChangeText: `Closes in ${formatDurationHm(minsToClose)}`,
      isRegularHours: true,
    };
  }

  if (minsOfDay < NYSE_OPEN_MIN) {
    const minsToOpen = NYSE_OPEN_MIN - minsOfDay;
    return {
      status: 'pre_market',
      label: 'Pre-Market',
      nextChangeText: `Opens in ${formatDurationHm(minsToOpen)}`,
      isRegularHours: false,
    };
  }

  const minsToNextOpen = MINUTES_PER_DAY - minsOfDay + NYSE_OPEN_MIN;
  return {
    status: 'after_hours',
    label: 'After-Hours',
    nextChangeText: `Opens in ${formatDurationHm(minsToNextOpen)}`,
    isRegularHours: false,
  };
}

export function computePoolImpactPct(amountUsd: number, poolTvlUsd: number): number {
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) return 0;
  if (!Number.isFinite(poolTvlUsd) || poolTvlUsd <= 0) return 100;
  const oneSideReserveUsd = poolTvlUsd / 2;
  return (amountUsd / (oneSideReserveUsd + amountUsd)) * 100;
}

export function computeSafeSplitUsd(
  amountUsd: number,
  poolTvlUsd: number,
  targetImpactPct = 0.55
): number {
  const safeOrder = Number.isFinite(amountUsd) && amountUsd > 0 ? amountUsd : 100;
  const safeTarget = Math.min(2, Math.max(0.1, targetImpactPct));

  if (!Number.isFinite(poolTvlUsd) || poolTvlUsd <= 0) {
    const fallback = Math.max(1, Number((safeOrder * 0.25).toFixed(2)));
    return fallback < safeOrder ? fallback : Number((safeOrder * 0.5).toFixed(2));
  }

  const f = safeTarget / 100;
  const oneSideReserveUsd = poolTvlUsd / 2;
  const maxOrderForTarget = (f / (1 - f)) * oneSideReserveUsd;

  if (!Number.isFinite(maxOrderForTarget) || maxOrderForTarget <= 0) {
    return Number((safeOrder * 0.25).toFixed(2));
  }

  let candidate = Math.min(maxOrderForTarget, safeOrder * 0.5);
  if (candidate >= 25) {
    candidate = Math.floor(candidate / 5) * 5;
  } else {
    candidate = Math.floor(candidate * 100) / 100;
  }

  if (candidate <= 0) {
    candidate = Number(Math.min(safeOrder * 0.25, maxOrderForTarget).toFixed(2));
  }
  if (candidate >= safeOrder) {
    candidate = Number((safeOrder * 0.5).toFixed(2));
  }
  return Math.max(0.01, candidate);
}

export function evaluateFairPrice(input: FairPriceInput): FairPriceVerdict {
  const amountUsd = Math.max(0, Number.isFinite(input.amountUsd) ? input.amountUsd : 0);
  const referenceUsd = Number.isFinite(input.referenceUsd) && input.referenceUsd > 0 ? input.referenceUsd : 0;
  const effectiveExecutionUsd =
    Number.isFinite(input.effectiveExecutionUsd) && input.effectiveExecutionUsd > 0
      ? input.effectiveExecutionUsd
      : referenceUsd;
  const bestPoolTvlUsd = Math.max(0, Number.isFinite(input.bestPoolTvlUsd) ? input.bestPoolTvlUsd : 0);
  const bankWireFeeUsd = input.bankWireFeeUsd ?? 25;

  const spreadPct =
    referenceUsd > 0 ? ((effectiveExecutionUsd - referenceUsd) / referenceUsd) * 100 : 0;
  // Exact value lost to above-reference execution: spend - (sharesOut * referenceUsd)
  const extraCostUsd =
    effectiveExecutionUsd > referenceUsd && referenceUsd > 0
      ? amountUsd * ((effectiveExecutionUsd - referenceUsd) / effectiveExecutionUsd)
      : 0;
  const savedVsBankWireUsd = Math.max(0, bankWireFeeUsd - extraCostUsd);

  let thinPoolTrapPct = 0;
  let savedVsWorstPoolUsd = 0;
  if (
    typeof input.worstPoolPriceUsd === 'number' &&
    Number.isFinite(input.worstPoolPriceUsd) &&
    input.worstPoolPriceUsd > effectiveExecutionUsd &&
    referenceUsd > 0
  ) {
    thinPoolTrapPct = ((input.worstPoolPriceUsd - referenceUsd) / referenceUsd) * 100;
    const extraFraction = (input.worstPoolPriceUsd - effectiveExecutionUsd) / input.worstPoolPriceUsd;
    savedVsWorstPoolUsd = Math.max(0, extraFraction * amountUsd);
  }

  if (spreadPct > 2.0) {
    const recommendedSafeSplitUsd = computeSafeSplitUsd(amountUsd, bestPoolTvlUsd);
    return {
      status: 'overpriced',
      headline: 'High markup detected on this order size',
      summary:
        'This order pushes through thin Solana liquidity and costs noticeably more than the global market price. Splitting into a smaller buy keeps the markup under 0.6%.',
      spreadPct,
      extraCostUsd,
      savedVsBankWireUsd,
      savedVsWorstPoolUsd,
      thinPoolTrapPct,
      recommendedSafeSplitUsd,
    };
  }

  const deepPoolFairCap = bestPoolTvlUsd >= 500_000 ? 0.8 : 0.6;

  if (!input.isRegularHours) {
    return {
      status: 'caution',
      headline: 'Wall Street is closed right now',
      summary:
        'US stock markets are closed, so onchain market makers widen spreads slightly. You can still buy now or wait for the next US open for tighter pricing.',
      spreadPct,
      extraCostUsd,
      savedVsBankWireUsd,
      savedVsWorstPoolUsd,
      thinPoolTrapPct,
      recommendedSafeSplitUsd: null,
    };
  }

  if (spreadPct > deepPoolFairCap) {
    return {
      status: 'caution',
      headline: 'Mild markup above global reference price',
      summary:
        'The best Solana route carries a modest spread over the global composite price. Review the extra cost before swapping or try a slightly smaller slice.',
      spreadPct,
      extraCostUsd,
      savedVsBankWireUsd,
      savedVsWorstPoolUsd,
      thinPoolTrapPct,
      recommendedSafeSplitUsd: null,
    };
  }

  return {
    status: 'fair',
    headline: 'Fair price verified on Solana',
    summary:
      'Your best Jupiter route tracks the global CoinGecko reference price closely with no thin-pool surcharge and pennies in Solana network fees.',
    spreadPct,
    extraCostUsd,
    savedVsBankWireUsd,
    savedVsWorstPoolUsd,
    thinPoolTrapPct,
    recommendedSafeSplitUsd: null,
  };
}
