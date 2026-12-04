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
import { AssetSquircleLogo } from './AssetStrip';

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
  const sharePriceLocal = asset.priceUsd * fxRate;
  const isDayPositive = asset.change24hPct >= 0;

  const sim = useMemo(
    () => simulateWeeklyDca(prices, weeklyAmountLocal, fxRate, windowDays),
    [prices, weeklyAmountLocal, fxRate, windowDays]
  );

  const isPositive = sim.differenceLocal >= 0;
  const strokeColor = isPositive ? '#A3F000' : '#FF635C';
  const fillId = `slice-dca-grad-${asset.symbol}-${isPositive ? 'pos' : 'neg'}`;
  const availableDays = prices.length;
  const limitedHistory = availableDays > 0 && availableDays < windowDays - 10;

  return (
    <section aria-label="Weekly savings time machine" className="flex flex-col">
      {/* Open Sculptural Asset Stage (Robinhood x Apple Stocks style, zero enclosing box) */}
      <div className="pb-6">
        <div className="flex items-center gap-3">
          <AssetSquircleLogo asset={asset} size={44} />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-[#F5F6F7] sm:text-3xl">
                {asset.name}
              </h1>
              <span className="rounded-md border border-[#242933] bg-[#14171D] px-2 py-0.5 font-mono text-xs font-semibold text-[#98A0AC]">
                {asset.symbol}
              </span>
              <span className="text-xs text-[#7D8593]">{asset.category}</span>
            </div>
            <p className="mt-0.5 text-xs text-[#98A0AC] sm:text-sm">{asset.shortDesc}</p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <span className="font-mono text-4xl font-bold tracking-[-0.03em] tabular-nums text-[#F5F6F7] sm:text-[46px]">
            {sharePriceLocal > 0 ? formatFiat(sharePriceLocal, currency) : '...'}
          </span>
          <span
            className={`font-mono text-sm font-semibold tabular-nums ${
              isDayPositive ? 'text-[#A3F000]' : 'text-[#FF635C]'
            }`}
          >
            {formatPct(asset.change24hPct)} today
          </span>
          {currency !== 'USD' && asset.priceUsd > 0 ? (
            <span className="font-mono text-xs tabular-nums text-[#8E96A4]">
              {formatFiat(asset.priceUsd, 'USD')} per share
            </span>
          ) : null}
        </div>
      </div>

      {/* Historical Weekly Savings Time Machine */}
      <div className="border-t border-[#1D2028] pt-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold tracking-[-0.02em] text-[#F5F6F7] sm:text-lg">
              What if you saved{' '}
              <span className="font-mono tabular-nums text-[#A3F000]">
                {formatFiat(weeklyAmountLocal, currency, { decimals: 0 })}
              </span>
              /week in {asset.name}?
            </h2>
            <p className="mt-1 text-xs text-[#98A0AC]">
              Real CoinGecko daily closes compared against holding idle cash.
            </p>
          </div>

          <div className="inline-flex items-center rounded-full border border-[#242933] bg-[#121418] p-0.5 text-xs">
            {WINDOWS.map((w) => {
              const active = windowDays === w.days;
              return (
                <button
                  key={w.days}
                  type="button"
                  onClick={() => onWindowDaysChange(w.days)}
                  className={`slice-press rounded-full px-3 py-1 font-semibold ${
                    active
                      ? 'bg-[#A3F000] text-[#090A0C]'
                      : 'text-[#98A0AC] hover:text-[#F5F6F7]'
                  }`}
                >
                  {w.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3 Clean Tabular Figures */}
        <div className="mt-5 grid grid-cols-1 gap-4 border-y border-[#1D2028] py-4 sm:grid-cols-3 sm:divide-x sm:divide-[#1D2028]">
          <div>
            <div className="text-xs text-[#98A0AC]">Total Saved</div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#F5F6F7]">
              {sim.weeksCount > 0 ? formatFiat(sim.totalSavedLocal, currency) : '...'}
            </div>
            <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#7D8593]">
              {sim.weeksCount > 0 ? `${sim.weeksCount} weekly buys` : ''}
            </div>
          </div>

          <div className="sm:pl-5">
            <div className="text-xs text-[#98A0AC]">Value Today</div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#F5F6F7]">
              {sim.weeksCount > 0 ? formatFiat(sim.valueTodayLocal, currency) : '...'}
            </div>
            {sim.totalShares > 0 ? (
              <div className="mt-0.5 font-mono text-[11px] tabular-nums text-[#7D8593]">
                {formatShares(sim.totalShares)} {asset.symbol} accumulated
              </div>
            ) : null}
          </div>

          <div className="sm:pl-5">
            <div className="text-xs text-[#98A0AC]">Difference vs. Cash</div>
            <div
              className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                isPositive ? 'text-[#A3F000]' : 'text-[#FF635C]'
              }`}
            >
              {sim.weeksCount > 0
                ? formatFiat(sim.differenceLocal, currency, { signed: true })
                : '...'}
            </div>
            {sim.weeksCount > 0 ? (
              <div
                className={`mt-0.5 font-mono text-xs font-semibold tabular-nums ${
                  isPositive ? 'text-[#A3F000]' : 'text-[#FF635C]'
                }`}
              >
                {formatPct(sim.differencePct)}
              </div>
            ) : null}
          </div>
        </div>

        {/* Clean Dark-Mode Area Chart */}
        <div className="mt-5 h-[240px] w-full min-w-0">
          {error ? (
            <div className="flex h-full items-center justify-center rounded-xl border border-[#FF635C]/30 bg-[#FF635C]/10 px-4 text-xs text-[#FFA39E]">
              {error}
            </div>
          ) : loading && sim.points.length < 2 ? (
            <div className="h-full animate-pulse rounded-xl bg-[#121418]" />
          ) : sim.points.length >= 2 ? (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sim.points} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={strokeColor} stopOpacity={0.24} />
                    <stop offset="95%" stopColor={strokeColor} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#1D212A" />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fontSize: 11, fill: '#A6AFBC' }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={28}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#A6AFBC' }}
                  tickLine={false}
                  axisLine={false}
                  width={68}
                  tickFormatter={(v: number) => formatFiat(v, currency, { decimals: 0 })}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#121418',
                    borderColor: '#2A303B',
                    borderRadius: '12px',
                    fontSize: '12px',
                    color: '#F5F6F7',
                  }}
                  labelStyle={{ color: '#98A0AC', marginBottom: '4px' }}
                  formatter={(value: unknown, name: unknown) => [
                    formatFiat(Number(value ?? 0), currency),
                    name === 'valueLocal' ? `${asset.name} value` : 'Cash saved',
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="savedLocal"
                  stroke="#5B6370"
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
            <div className="flex h-full items-center justify-center text-xs text-[#98A0AC]">
              Not enough historical price points yet for this window.
            </div>
          )}
        </div>

        {/* Weekly Deposit Slider */}
        <div className="mt-5 rounded-xl border border-[#1E222B] bg-[#121418] px-4 py-3.5">
          <div className="mb-2 flex items-center justify-between text-xs text-[#98A0AC]">
            <label htmlFor="slice-weekly-slider" className="font-medium">
              Adjust weekly savings
            </label>
            <span className="font-mono font-semibold tabular-nums text-[#F5F6F7]">
              {formatFiat(weeklyAmountLocal, currency, { decimals: 0 })} / week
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
          <div className="mt-1.5 flex justify-between font-mono text-[11px] tabular-nums text-[#7D8593]">
            <span>{formatFiat(sliderCfg.min, currency, { decimals: 0 })}</span>
            <span>{formatFiat(sliderCfg.max, currency, { decimals: 0 })}</span>
          </div>
        </div>

        <p className="mt-3 text-xs text-[#7D8593]">
          {limitedHistory
            ? `Showing all ${availableDays} available CoinGecko trading days for ${asset.name}. `
            : 'Based on real historical CoinGecko daily closing prices. '}
          Gains and losses are shown as they happened. Past performance does not guarantee future
          results.
        </p>
      </div>
    </section>
  );
}
