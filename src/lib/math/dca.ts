export type DcaWindowDays = 90 | 180 | 365;

export interface DcaTimelinePoint {
  timestamp: number;
  dateLabel: string;
  savedLocal: number;
  valueLocal: number;
  priceLocal: number;
}

export interface DcaSimulationResult {
  windowDays: DcaWindowDays;
  weeksCount: number;
  totalSavedLocal: number;
  valueTodayLocal: number;
  differenceLocal: number;
  differencePct: number;
  totalShares: number;
  startPriceLocal: number;
  endPriceLocal: number;
  points: DcaTimelinePoint[];
}

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;

const SHORT_DATE_FMT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

export function simulateWeeklyDca(
  prices: Array<[number, number]>,
  weeklyAmountLocal: number,
  fxRatePerUsd: number,
  windowDays: DcaWindowDays
): DcaSimulationResult {
  const safeWeeklyLocal = Math.max(0, Number.isFinite(weeklyAmountLocal) ? weeklyAmountLocal : 0);
  const safeFx = Number.isFinite(fxRatePerUsd) && fxRatePerUsd > 0 ? fxRatePerUsd : 1;

  const clean = prices
    .filter(
      (p) =>
        Array.isArray(p) &&
        p.length >= 2 &&
        Number.isFinite(p[0]) &&
        Number.isFinite(p[1]) &&
        p[1] > 0
    )
    .map(([ts, priceUsd]): [number, number] => [ts, priceUsd])
    .sort((a, b) => a[0] - b[0]);

  if (clean.length === 0 || safeWeeklyLocal === 0) {
    return {
      windowDays,
      weeksCount: 0,
      totalSavedLocal: 0,
      valueTodayLocal: 0,
      differenceLocal: 0,
      differencePct: 0,
      totalShares: 0,
      startPriceLocal: 0,
      endPriceLocal: 0,
      points: [],
    };
  }

  const latestTs = clean[clean.length - 1][0];
  const cutoffTs = latestTs - windowDays * DAY_MS;
  const windowed = clean.filter(([ts]) => ts >= cutoffTs);
  const series = windowed.length >= 2 ? windowed : clean;

  const weeklyUsd = safeWeeklyLocal / safeFx;
  let totalShares = 0;
  let totalSavedLocal = 0;
  let weeksCount = 0;
  let nextBuyTs = series[0][0];

  const points: DcaTimelinePoint[] = [];

  for (let i = 0; i < series.length; i++) {
    const [ts, priceUsd] = series[i];
    const isBuyStep = ts >= nextBuyTs - 12 * 3_600_000;

    if (isBuyStep) {
      totalShares += weeklyUsd / priceUsd;
      totalSavedLocal += safeWeeklyLocal;
      weeksCount += 1;
      nextBuyTs = ts + WEEK_MS;
    }

    const priceLocal = priceUsd * safeFx;
    const valueLocal = totalShares * priceLocal;

    if (isBuyStep || i === series.length - 1) {
      points.push({
        timestamp: ts,
        dateLabel: SHORT_DATE_FMT.format(new Date(ts)),
        savedLocal: Number(totalSavedLocal.toFixed(2)),
        valueLocal: Number(valueLocal.toFixed(2)),
        priceLocal: Number(priceLocal.toFixed(2)),
      });
    }
  }

  const startPriceLocal = series[0][1] * safeFx;
  const endPriceLocal = series[series.length - 1][1] * safeFx;
  const valueTodayLocal = totalShares * endPriceLocal;
  const differenceLocal = valueTodayLocal - totalSavedLocal;
  const differencePct = totalSavedLocal > 0 ? (differenceLocal / totalSavedLocal) * 100 : 0;

  return {
    windowDays,
    weeksCount,
    totalSavedLocal: Number(totalSavedLocal.toFixed(2)),
    valueTodayLocal: Number(valueTodayLocal.toFixed(2)),
    differenceLocal: Number(differenceLocal.toFixed(2)),
    differencePct: Number(differencePct.toFixed(2)),
    totalShares,
    startPriceLocal: Number(startPriceLocal.toFixed(2)),
    endPriceLocal: Number(endPriceLocal.toFixed(2)),
    points,
  };
}
