import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ASSETS, CURRENCIES, getAssetById, getAssetBySymbol, SOL_MINT, USDC_MINT } from '@/lib/assets';
import { getSellRawAmount, getSettlementMint } from '@/lib/jupiter';
import {
  computeMarketHours,
  computePoolImpactPct,
  computeSafeSplitUsd,
  evaluateFairPrice,
} from '@/lib/math/fairPrice';
import { simulateWeeklyDca } from '@/lib/math/dca';
import { formatFiat, formatPct, formatShares } from '@/lib/math/format';

describe('Slice asset and currency catalog', () => {
  it('defines all 8 verified xStocks and Gold mints with Token-2022 8-decimal metadata', () => {
    expect(ASSETS).toHaveLength(8);
    const symbols = ASSETS.map((a) => a.symbol);
    expect(symbols).toEqual([
      'NVDAx',
      'SPCXx',
      'AAPLx',
      'TSLAx',
      'SPYx',
      'QQQx',
      'GOOGLx',
      'GLDx',
    ]);

    for (const asset of ASSETS) {
      expect(asset.decimals).toBe(8);
      expect(asset.tokenProgram).toBe('token-2022');
      expect(asset.mint.length).toBeGreaterThan(30);
      expect(asset.coingeckoId.length).toBeGreaterThan(3);
    }

    expect(getAssetBySymbol('nvdax')?.coingeckoId).toBe('nvidia-xstock');
    expect(getAssetById('gold-xstock')?.symbol).toBe('GLDx');
    expect(getAssetBySymbol('UNKNOWN')).toBeUndefined();
  });

  it('defines all 8 local currencies with sensible presets', () => {
    expect(Object.keys(CURRENCIES)).toEqual([
      'USD',
      'EUR',
      'SGD',
      'JPY',
      'PHP',
      'INR',
      'BRL',
      'NGN',
    ]);
    expect(CURRENCIES.PHP.presets).toEqual([500, 2500, 10000]);
    expect(CURRENCIES.USD.presets).toEqual([10, 50, 250]);
  });
});

describe('Wall Street market hours clock (America/New_York DST & weekends)', () => {
  it('detects regular open hours during winter EST', () => {
    // Fri Dec 4, 2026 15:00 UTC = 10:00 AM EST
    const res = computeMarketHours(new Date('2026-12-04T15:00:00Z'));
    expect(res.status).toBe('open');
    expect(res.isRegularHours).toBe(true);
    expect(res.label).toBe('Wall Street Open');
    expect(res.nextChangeText).toContain('6h');
    expect(res.nextChangeText).not.toContain('-');
  });

  it('detects regular open hours during summer EDT', () => {
    // Wed Jul 8, 2026 14:00 UTC = 10:00 AM EDT
    const res = computeMarketHours(new Date('2026-07-08T14:00:00Z'));
    expect(res.status).toBe('open');
    expect(res.isRegularHours).toBe(true);
    expect(res.nextChangeText).toContain('6h');
  });

  it('detects pre-market hours and positive countdown to 9:30 AM ET', () => {
    // Fri Dec 4, 2026 12:00 UTC = 07:00 AM EST -> 2h 30m until 9:30 AM EST
    const res = computeMarketHours(new Date('2026-12-04T12:00:00Z'));
    expect(res.status).toBe('pre_market');
    expect(res.isRegularHours).toBe(false);
    expect(res.nextChangeText).toContain('2h 30m');
  });

  it('detects weekday after-hours and positive countdown to next day open', () => {
    // Thu Dec 3, 2026 22:30 UTC = 17:30 EST -> 16h 0m until Fri 9:30 AM EST
    const res = computeMarketHours(new Date('2026-12-03T22:30:00Z'));
    expect(res.status).toBe('after_hours');
    expect(res.isRegularHours).toBe(false);
    expect(res.nextChangeText).toContain('16h');
  });

  it('rolls Friday post-close and Saturday/Sunday cleanly into weekend status', () => {
    const fridayNight = computeMarketHours(new Date('2026-12-04T22:00:00Z'));
    const saturday = computeMarketHours(new Date('2026-12-05T15:00:00Z'));
    const sunday = computeMarketHours(new Date('2026-12-06T23:00:00Z'));

    for (const state of [fridayNight, saturday, sunday]) {
      expect(state.status).toBe('weekend');
      expect(state.isRegularHours).toBe(false);
      expect(state.nextChangeText).toContain('Mon 9:30 AM ET');
      expect(state.nextChangeText).not.toContain('-');
    }
  });
});

describe('Fair Price Shield verdict and thin-pool safe split math', () => {
  it('returns fair verdict when spread is tight during Wall Street open hours', () => {
    const res = evaluateFairPrice({
      amountUsd: 45,
      referenceUsd: 140,
      effectiveExecutionUsd: 140.35, // +0.25%
      bestPoolTvlUsd: 1_200_000,
      worstPoolPriceUsd: 145.6, // +4.0% thin pool trap
      worstPoolTvlUsd: 18_000,
      isRegularHours: true,
    });

    expect(res.status).toBe('fair');
    expect(res.spreadPct).toBeCloseTo(0.25, 2);
    expect(res.savedVsBankWireUsd).toBeGreaterThan(24);
    expect(res.savedVsWorstPoolUsd).toBeGreaterThan(1);
    expect(res.recommendedSafeSplitUsd).toBeNull();
  });

  it('returns fair verdict up to 0.8% when route uses a deep pool during regular hours', () => {
    const res = evaluateFairPrice({
      amountUsd: 100,
      referenceUsd: 200,
      effectiveExecutionUsd: 201.4, // +0.70%
      bestPoolTvlUsd: 800_000,
      isRegularHours: true,
    });
    expect(res.status).toBe('fair');
  });

  it('returns caution verdict when Wall Street is closed even on small spread', () => {
    const res = evaluateFairPrice({
      amountUsd: 50,
      referenceUsd: 140,
      effectiveExecutionUsd: 140.42, // +0.30%
      bestPoolTvlUsd: 900_000,
      isRegularHours: false,
    });

    expect(res.status).toBe('caution');
    expect(res.headline).toContain('Wall Street');
    expect(res.extraCostUsd).toBeGreaterThanOrEqual(0);
  });

  it('returns caution verdict on mild markup (0.6% to 2.0%) during regular hours', () => {
    const res = evaluateFairPrice({
      amountUsd: 250,
      referenceUsd: 225,
      effectiveExecutionUsd: 228.15, // +1.4%
      bestPoolTvlUsd: 200_000,
      isRegularHours: true,
    });

    expect(res.status).toBe('caution');
    expect(res.spreadPct).toBeCloseTo(1.4, 1);
    expect(res.extraCostUsd).toBeCloseTo(3.5, 1);
  });

  it('flags overpriced on large thin-pool order and calculates valid safe split below 0.6% impact', () => {
    // ~PHP 500,000 (~$8,600) hitting a thin $80,000 pool
    const amountUsd = 8600;
    const poolTvlUsd = 80_000;
    const res = evaluateFairPrice({
      amountUsd,
      referenceUsd: 225,
      effectiveExecutionUsd: 233.55, // +3.8%
      bestPoolTvlUsd: poolTvlUsd,
      isRegularHours: true,
    });

    expect(res.status).toBe('overpriced');
    expect(res.recommendedSafeSplitUsd).not.toBeNull();
    const safeSplit = res.recommendedSafeSplitUsd as number;
    expect(Number.isFinite(safeSplit)).toBe(true);
    expect(safeSplit).toBeGreaterThan(0);
    expect(safeSplit).toBeLessThan(amountUsd);
    expect(computePoolImpactPct(safeSplit, poolTvlUsd)).toBeLessThanOrEqual(0.601);
  });

  it('never reports extra markup cost greater than the order spend on extreme spreads', () => {
    const amountUsd = 390_000;
    const res = evaluateFairPrice({
      amountUsd,
      referenceUsd: 346.5,
      effectiveExecutionUsd: 946.66, // +173.2% spread
      bestPoolTvlUsd: 306_000,
      isRegularHours: true,
    });

    expect(res.status).toBe('overpriced');
    expect(res.extraCostUsd).toBeGreaterThan(0);
    expect(res.extraCostUsd).toBeLessThan(amountUsd);
    // Exact value lost = spend - (sharesOut * referenceUsd) ~= 247,246
    expect(res.extraCostUsd).toBeCloseTo(amountUsd * (1 - 346.5 / 946.66), 1);
  });

  it('handles zero or tiny pool TVL without returning NaN or negative safe split', () => {
    const splitZero = computeSafeSplitUsd(1000, 0);
    expect(Number.isFinite(splitZero)).toBe(true);
    expect(splitZero).toBeGreaterThan(0);
    expect(splitZero).toBeLessThan(1000);
  });
});

describe('Weekly DCA Time Machine simulator', () => {
  const dayMs = 86_400_000;
  const start = Date.UTC(2025, 11, 5);

  it('computes honest positive growth on rising 365-day daily series', () => {
    const prices: Array<[number, number]> = Array.from({ length: 365 }, (_, i) => [
      start + i * dayMs,
      100 + i * 0.25, // rises from $100 to ~$191
    ]);

    const res = simulateWeeklyDca(prices, 500, 58, 365);
    expect(res.weeksCount).toBeGreaterThanOrEqual(52);
    expect(res.totalSavedLocal).toBeCloseTo(res.weeksCount * 500, 1);
    expect(res.valueTodayLocal).toBeGreaterThan(res.totalSavedLocal);
    expect(res.differenceLocal).toBeGreaterThan(0);
    expect(res.differencePct).toBeGreaterThan(0);
    expect(res.points.length).toBeGreaterThanOrEqual(50);
  });

  it('reports negative returns honestly when the asset fell over the chosen window', () => {
    const prices: Array<[number, number]> = Array.from({ length: 365 }, (_, i) => [
      start + i * dayMs,
      200 - i * 0.22, // falls from $200 to ~$119.92
    ]);

    const res = simulateWeeklyDca(prices, 500, 58, 180);
    expect(res.valueTodayLocal).toBeLessThan(res.totalSavedLocal);
    expect(res.differenceLocal).toBeLessThan(0);
    expect(res.differencePct).toBeLessThan(0);
  });

  it('slices 90d, 180d, and 365d windows accurately without NaN on flat prices', () => {
    const flat: Array<[number, number]> = Array.from({ length: 365 }, (_, i) => [
      start + i * dayMs,
      150,
    ]);

    const r90 = simulateWeeklyDca(flat, 500, 58, 90);
    const r180 = simulateWeeklyDca(flat, 500, 58, 180);
    const r365 = simulateWeeklyDca(flat, 500, 58, 365);

    expect(r90.weeksCount).toBeLessThan(r180.weeksCount);
    expect(r180.weeksCount).toBeLessThan(r365.weeksCount);
    expect(r90.differenceLocal).toBeCloseTo(0, 2);
    expect(r90.differencePct).toBeCloseTo(0, 2);
    expect(r365.startDateLabel).toBe('Dec 2025');
    expect(r365.endDateLabel).toBe('Dec 2026');
  });

  it('preserves sub-cent priceLocal precision on low-unit-price coins', () => {
    const bonkLike: Array<[number, number]> = Array.from({ length: 30 }, (_, i) => [
      start + i * dayMs,
      0.000002 + i * 0.00000002,
    ]);
    const res = simulateWeeklyDca(bonkLike, 10, 1, 90);
    expect(res.points.length).toBeGreaterThanOrEqual(4);
    expect(res.points[0].priceLocal).toBeGreaterThan(0);
    expect(res.endPriceLocal).toBeGreaterThan(res.startPriceLocal);
  });
});

describe('Currency, share, and percentage formatting', () => {
  it('formats sub-dollar fees, sub-cent coins, standard PHP, and zero-decimal JPY without RangeError', () => {
    expect(formatFiat(0.03, 'PHP')).toMatch(/₱\s?0\.03/);
    expect(formatFiat(2500, 'PHP')).toMatch(/₱\s?2,500/);
    expect(formatFiat(42.5, 'USD')).toBe('$42.50');
    expect(formatFiat(0.00000657, 'USD')).toBe('$0.000007');
    expect(formatFiat(0.2035, 'USD')).toBe('$0.2035');
    const jpy = formatFiat(1_250_000, 'JPY');
    expect(jpy).toContain('1,250,000');
    expect(jpy).not.toContain('.');
  });

  it('formats fractional shares cleanly across magnitudes', () => {
    expect(formatShares(0)).toBe('0');
    expect(formatShares(0.00421)).toBe('0.00421');
    expect(formatShares(0.2684)).toBe('0.2684');
    expect(formatShares(12.3456)).toBe('12.35');
  });

  it('formats signed percentages cleanly', () => {
    expect(formatPct(3.42)).toBe('+3.42%');
    expect(formatPct(-5.4)).toBe('-5.40%');
    expect(formatPct(0)).toBe('0.00%');
  });
});

describe('Sell-side Fair Price Shield and Jupiter raw amount conversion', () => {
  it('returns fair exit verdict when sell execution tracks CoinGecko reference closely', () => {
    const res = evaluateFairPrice({
      side: 'sell',
      amountUsd: 140,
      referenceUsd: 140,
      effectiveExecutionUsd: 139.58, // 0.30% below reference
      bestPoolTvlUsd: 1_200_000,
      isRegularHours: true,
    });
    expect(res.status).toBe('fair');
    expect(res.spreadPct).toBeCloseTo(0.3, 2);
    expect(res.headline).toContain('Fair exit price');
    expect(res.extraCostUsd).toBeCloseTo(0.42, 2);
  });

  it('flags high exit slippage when large sell receives >2% below global reference', () => {
    const res = evaluateFairPrice({
      side: 'sell',
      amountUsd: 12_000,
      referenceUsd: 200,
      effectiveExecutionUsd: 190, // 5.0% exit discount
      bestPoolTvlUsd: 120_000,
      isRegularHours: true,
    });
    expect(res.status).toBe('overpriced');
    expect(res.spreadPct).toBeCloseTo(5.0, 2);
    expect(res.extraCostUsd).toBeCloseTo(600, 1);
    expect(res.recommendedSafeSplitUsd).not.toBeNull();
    expect(res.recommendedSafeSplitUsd as number).toBeLessThan(12_000);
  });

  it('converts fractional xStock shares to Token-2022 8-decimal raw integers and settlement mints', () => {
    const sell = getSellRawAmount(0.25, 8);
    expect(sell.amountRaw).toBe('25000000');
    expect(sell.sharesClean).toBeCloseTo(0.25, 8);

    expect(getSettlementMint('USDC')).toEqual({ outputMint: USDC_MINT, outputDecimals: 6 });
    expect(getSettlementMint('SOL')).toEqual({ outputMint: SOL_MINT, outputDecimals: 9 });
  });
});

describe('UI copy hygiene regression checks', () => {
  it('contains zero middots, zero em dashes, and zero read-only preview meta-text in src/', () => {
    const srcRoot = path.resolve(process.cwd(), 'src');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
      }
    };
    walk(srcRoot);
    expect(files.length).toBeGreaterThan(10);

    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      expect(text, `Found middot in ${file}`).not.toContain('\u00b7');
      expect(text, `Found em dash in ${file}`).not.toContain('\u2014');
      expect(text.toLowerCase(), `Found read-only preview in ${file}`).not.toContain(
        'read-only preview'
      );
      expect(text, `Found Sparkles AI-cliche icon in ${file}`).not.toMatch(/\bSparkles\b/);
    }
  });
});
