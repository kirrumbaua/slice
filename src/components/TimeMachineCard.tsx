'use client';

import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CURRENCIES, CurrencyCode } from '@/lib/assets';
import { LiveAssetQuote } from '@/lib/coingecko';
import { DcaWindowDays, simulateWeeklyDca } from '@/lib/math/dca';
import { formatFiat, formatPct, formatShares } from '@/lib/math/format';

interface TimeMachineCardProps {
  asset: LiveAssetQuote;
  currency: CurrencyCode;
  fxRate: number;
  weeklyAmountLocal: number;
  onWeeklyAmountChange: (next: number) => void;
  windowDays: DcaWindowDays;
  onWindowDaysChange: (next: DcaWindowDays) => void;
  prices: Array<[number, number]>;
  loading: boolean;
  error: string | null;
}

const WINDOWS: Array<{ days: DcaWindowDays; label: string }> = [
  { days: 90, label: '3M' },
  { days: 180, label: '6M' },
  { days: 365, label: '1Y' },
];

export default function TimeMachineCard({
  asset,
  currency,
  fxRate,
  weeklyAmountLocal,
  onWeeklyAmountChange,
  windowDays,
  onWindowDaysChange,
  prices,
  loading,
  error,
}: TimeMachineCardProps) {
  const sliderCfg = CURRENCIES[currency].weeklySlider;

  const sim = useMemo(
    () => simulateWeeklyDca(prices, weeklyAmountLocal, fxRate, windowDays),
    [prices, weeklyAmountLocal, fxRate, windowDays]
  );

  const isPositive = sim.differenceLocal >= 0;
  const strokeColor = isPositive ? '#0B6E4F' : '#B02514';
  const fillId = `slice-dca-grad-${asset.symbol}-${isPositive ? 'pos' : 'neg'}`;
  const availableDays = prices.length;
  const limitedHistory = availableDays > 0 && availableDays < windowDays - 10;

  return (
    <section
      aria-label="Weekly savings time machine"
      className="rounded-2xl border border-[#E7E4DC] bg-white p-5 sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-[-0.02em] text-[#141716] sm:text-xl">
            What if you saved{' '}
            <span className="font-mono tabular-nums text-[#0B6E4F]">
              {formatFiat(weeklyAmountLocal, currency, { decimals: 0 })}
            </span>
            /week in {asset.name}?
          </h2>
          <p className="mt-1 text-xs text-[#5C635F] sm:text-sm">
            Real CoinGecko daily closing prices compared against keeping cash idle.
          </p>
        </div>

        <div className="inline-flex items-center rounded-full border border-[#E7E4DC] bg-[#FAF9F6] p-0.5 text-xs">
          {WINDOWS.map((w) => {
            const active = windowDays === w.days;
            return (
              <button
                key={w.days}
                type="button"
                onClick={() => onWindowDaysChange(w.days)}
                className={`slice-press rounded-full px-3 py-1 font-semibold ${
                  active
                    ? 'border border-[#E2DFD6] bg-white text-[#141716]'
                    : 'text-[#5C635F] hover:text-[#141716]'
                }`}
              >
                {w.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Weekly Slider */}
      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between text-xs text-[#5C635F]">
          <label htmlFor="slice-weekly-slider" className="font-medium">
            Weekly deposit
          </label>
          <span className="font-mono font-semibold tabular-nums text-[#141716]">
            {formatFiat(weeklyAmountLocal, currency, { decimals: 0 })} / week ({sim.weeksCount}{' '}
            weeks)
          </span>
        </div>
        <input
          id="slice-weekly-slider"
          type="range"
          min={sliderCfg.min}
          max={sliderCfg.max}
          step={sliderCfg.step}
          value={weeklyAmountLocal}
          onChange={(e) => onWeeklyAmountChange(Number(e.target.value))}
          className="slice-slider w-full"
        />
        <div className="mt-1 flex justify-between font-mono text-[11px] tabular-nums text-[#5C635F]">
          <span>{formatFiat(sliderCfg.min, currency, { decimals: 0 })}</span>
          <span>{formatFiat(sliderCfg.max, currency, { decimals: 0 })}</span>
        </div>
      </div>

      {/* 3 Plain-English Summary Figures */}
      <div className="mt-6 grid grid-cols-1 gap-4 border-y border-[#EFECE4] py-4 sm:grid-cols-3 sm:divide-x sm:divide-[#EFECE4]">
        <div>
          <div className="text-xs text-[#5C635F]">Total Saved</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#141716]">
            {sim.weeksCount > 0 ? formatFiat(sim.totalSavedLocal, currency) : '...'}
          </div>
        </div>

        <div className="sm:pl-5">
          <div className="text-xs text-[#5C635F]">Value Today</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#141716]">
            {sim.weeksCount > 0 ? formatFiat(sim.valueTodayLocal, currency) : '...'}
          </div>
          {sim.totalShares > 0 ? (
            <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#5C635F]">
              {formatShares(sim.totalShares)} {asset.symbol} accumulated
            </div>
          ) : null}
        </div>

        <div className="sm:pl-5">
          <div className="text-xs text-[#5C635F]">Difference vs. Cash</div>
          <div
            className={`mt-1 font-mono text-xl font-bold tabular-nums ${
              isPositive ? 'text-[#0B6E4F]' : 'text-[#B02514]'
            }`}
          >
            {sim.weeksCount > 0
              ? formatFiat(sim.differenceLocal, currency, { signed: true })
              : '...'}
          </div>
          {sim.weeksCount > 0 ? (
            <div
              className={`mt-0.5 font-mono text-xs font-medium tabular-nums ${
                isPositive ? 'text-[#0B6E4F]' : 'text-[#B02514]'
              }`}
            >
              {formatPct(sim.differencePct)}
            </div>
          ) : null}
        </div>
      </div>

      {/* Clean Area Chart */}
      <div className="mt-5 h-[240px] w-full min-w-0">
        {error ? (
          <div className="flex h-full items-center justify-center rounded-xl border border-[#F0B9B0] bg-[#FCECE9] px-4 text-xs text-[#B02514]">
            {error}
          </div>
        ) : loading && sim.points.length < 2 ? (
          <div className="h-full animate-pulse rounded-xl bg-[#FAF9F6]" />
        ) : sim.points.length >= 2 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={sim.points} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={strokeColor} stopOpacity={0.2} />
                  <stop offset="95%" stopColor={strokeColor} stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#EFECE4" />
              <XAxis
                dataKey="dateLabel"
                tick={{ fontSize: 11, fill: '#5C635F' }}
                tickLine={false}
                axisLine={false}
                minTickGap={28}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#5C635F' }}
                tickLine={false}
                axisLine={false}
                width={66}
                tickFormatter={(v: number) => formatFiat(v, currency, { decimals: 0 })}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#E7E4DC',
                  borderRadius: '12px',
                  fontSize: '12px',
                  color: '#141716',
                }}
                formatter={(value: unknown, name: unknown) => [
                  formatFiat(Number(value ?? 0), currency),
                  name === 'valueLocal' ? `${asset.name} value` : 'Cash saved',
                ]}
              />
              <Area
                type="monotone"
                dataKey="savedLocal"
                stroke="#8F948F"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                fill="none"
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="valueLocal"
                stroke={strokeColor}
                strokeWidth={2.25}
                fill={`url(#${fillId})`}
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-[#5C635F]">
            Not enough historical price points yet for this window.
          </div>
        )}
      </div>

      <p className="mt-3 text-xs text-[#5C635F]">
        {limitedHistory
          ? `Showing all ${availableDays} available CoinGecko trading days for ${asset.name}. `
          : 'Based on real historical CoinGecko daily closing prices. '}
        Gains and losses are shown as they happened. Past performance does not guarantee future
        results.
      </p>
    </section>
  );
}
