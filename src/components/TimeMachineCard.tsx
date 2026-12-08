'use client';

import { useMemo } from 'react';
import NumberFlow, { NumberFlowGroup } from '@number-flow/react';
import { cn } from 'cn';
import { RefreshCw } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { CURRENCIES, CurrencyCode } from '@/lib/assets';
import { LiveAssetQuote } from '@/lib/coingecko';
import { DcaWindowDays, simulateWeeklyDca } from '@/lib/math/dca';
import { formatFiat, formatPct, formatShares } from '@/lib/math/format';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Slider } from '@/components/ui/slider';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';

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
  onRetryHistory: () => void;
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
  onRetryHistory,
}: TimeMachineCardProps) {
  const currencyCfg = CURRENCIES[currency];
  const sliderCfg = currencyCfg.weeklySlider;
  const fiatDecimals = currency === 'JPY' ? 0 : 2;

  const sim = useMemo(
    () => simulateWeeklyDca(prices, weeklyAmountLocal, fxRate, windowDays),
    [prices, weeklyAmountLocal, fxRate, windowDays]
  );

  const isPositive = sim.differenceLocal >= 0;
  const curveColor = isPositive ? 'var(--primary)' : 'var(--destructive)';
  const fillId = `slice-dca-grad-${asset.symbol.replace(/[^a-zA-Z0-9]/g, '')}-${
    isPositive ? 'pos' : 'neg'
  }`;
  const availableDays = prices.length;
  const limitedHistory = availableDays > 0 && availableDays < windowDays - 10;
  const pluralUnit =
    asset.unitLabel === 'oz' ? 'oz' : asset.unitLabel === 'coin' ? 'coins' : 'shares';

  const chartConfig = useMemo<ChartConfig>(
    () => ({
      valueLocal: {
        label: `${asset.name} value`,
        color: curveColor,
      },
      savedLocal: {
        label: 'Cash saved',
        color: 'var(--chart-2)',
      },
    }),
    [asset.name, curveColor]
  );

  return (
    <section aria-label="Weekly savings simulator" className="flex flex-col gap-4">
      <Separator />

      <div className="flex flex-wrap items-start justify-between gap-3 pt-1">
        <div>
          <h2 className="text-base font-bold tracking-[-0.02em] text-foreground sm:text-lg">
            What if you saved{' '}
            <span className="font-mono tabular-nums text-primary">
              {formatFiat(weeklyAmountLocal, currency, { decimals: 0 })}
            </span>
            /week in {asset.name}?
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Real CoinGecko historical prices compared against holding cash.
          </p>
        </div>

        <Tabs
          value={String(windowDays)}
          onValueChange={(v) => onWindowDaysChange(Number(v) as DcaWindowDays)}
        >
          <TabsList className="h-8 border border-border bg-card p-0.5">
            {WINDOWS.map((w) => (
              <TabsTrigger
                key={w.days}
                value={String(w.days)}
                className="px-3 text-xs font-semibold data-active:border-transparent data-active:bg-secondary data-active:text-foreground dark:data-active:bg-secondary"
              >
                {w.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {/* 3 Hairline-Separated Key Figures */}
      <NumberFlowGroup>
        <div className="grid grid-cols-1 gap-4 border-y border-border py-3.5 sm:grid-cols-3 sm:divide-x sm:divide-border">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-muted-foreground">Total saved</span>
            <span className="font-mono text-xl font-bold tabular-nums text-foreground">
              {sim.weeksCount > 0 ? (
                <NumberFlow
                  value={sim.totalSavedLocal}
                  prefix={currencyCfg.symbol}
                  locales="en-US"
                  format={{
                    minimumFractionDigits: fiatDecimals,
                    maximumFractionDigits: fiatDecimals,
                  }}
                />
              ) : (
                '...'
              )}
            </span>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {sim.weeksCount > 0 ? `${sim.weeksCount} weekly buys` : ''}
            </span>
          </div>

          <div className="flex flex-col gap-0.5 sm:pl-5">
            <span className="text-xs text-muted-foreground">Value today</span>
            <span className="font-mono text-xl font-bold tabular-nums text-foreground">
              {sim.weeksCount > 0 ? (
                <NumberFlow
                  value={sim.valueTodayLocal}
                  prefix={currencyCfg.symbol}
                  locales="en-US"
                  format={{
                    minimumFractionDigits: fiatDecimals,
                    maximumFractionDigits: fiatDecimals,
                  }}
                />
              ) : (
                '...'
              )}
            </span>
            {sim.totalShares > 0 ? (
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {formatShares(sim.totalShares)} {pluralUnit} of {asset.name}
              </span>
            ) : null}
          </div>

          <div className="flex flex-col gap-0.5 sm:pl-5">
            <span className="text-xs text-muted-foreground">Difference vs. cash</span>
            <span
              className={cn(
                'font-mono text-xl font-bold tabular-nums',
                isPositive ? 'text-primary' : 'text-destructive'
              )}
            >
              {sim.weeksCount > 0 ? (
                <NumberFlow
                  value={Math.abs(sim.differenceLocal)}
                  prefix={`${sim.differenceLocal >= 0 ? '+' : '-'}${currencyCfg.symbol}`}
                  locales="en-US"
                  format={{
                    minimumFractionDigits: fiatDecimals,
                    maximumFractionDigits: fiatDecimals,
                  }}
                />
              ) : (
                '...'
              )}
            </span>
            {sim.weeksCount > 0 ? (
              <span
                className={cn(
                  'font-mono text-xs font-semibold tabular-nums',
                  isPositive ? 'text-primary' : 'text-destructive'
                )}
              >
                {formatPct(sim.differencePct)}
              </span>
            ) : null}
          </div>
        </div>
      </NumberFlowGroup>

      {/* Chart Area */}
      <div className="w-full min-w-0">
        {error ? (
          <Alert variant="destructive" className="border-destructive/30 bg-destructive/[0.07]">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <span>{error}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRetryHistory}
                className="h-8 gap-1.5 text-xs font-semibold"
              >
                <RefreshCw className="size-3.5" />
                Retry chart
              </Button>
            </AlertDescription>
          </Alert>
        ) : loading && sim.points.length < 2 ? (
          <Skeleton className="h-[212px] w-full rounded-xl" />
        ) : sim.points.length >= 2 ? (
          <ChartContainer config={chartConfig} className="aspect-auto h-[212px] w-full">
            <AreaChart data={sim.points} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-valueLocal)" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="var(--color-valueLocal)" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="dateLabel"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={28}
              />
              <YAxis
                tick={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}
                tickLine={false}
                axisLine={false}
                width={72}
                tickFormatter={(v: number) => formatFiat(v, currency, { decimals: 0 })}
              />
              <ChartTooltip
                cursor={{ stroke: 'var(--input)', strokeWidth: 1 }}
                content={
                  <ChartTooltipContent
                    className="border-border bg-popover"
                    formatter={(value, name, item) => (
                      <div className="flex w-full items-center justify-between gap-4">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="size-2 shrink-0 rounded-[2px]"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="text-muted-foreground">
                            {name === 'valueLocal' ? `${asset.name} value` : 'Cash saved'}
                          </span>
                        </div>
                        <span className="font-mono font-medium tabular-nums text-foreground">
                          {formatFiat(Number(value ?? 0), currency)}
                        </span>
                      </div>
                    )}
                  />
                }
              />
              <Area
                type="monotone"
                dataKey="savedLocal"
                stroke="var(--color-savedLocal)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                fill="none"
                isAnimationActive={false}
              />
              <Area
                type="monotone"
                dataKey="valueLocal"
                stroke="var(--color-valueLocal)"
                strokeWidth={2.25}
                fill={`url(#${fillId})`}
                isAnimationActive={false}
              />
            </AreaChart>
          </ChartContainer>
        ) : (
          <div className="flex h-[212px] items-center justify-center rounded-xl border border-border bg-card/50 text-xs text-muted-foreground">
            Not enough historical price points yet for this window.
          </div>
        )}
      </div>

      {/* Weekly Savings Slider */}
      <div className="flex flex-col gap-3 border-t border-border pt-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-muted-foreground">Adjust weekly savings</span>
          <span className="font-mono font-semibold tabular-nums text-foreground">
            {formatFiat(weeklyAmountLocal, currency, { decimals: 0 })} / week
          </span>
        </div>
        <Slider
          aria-label="Adjust weekly savings"
          min={sliderCfg.min}
          max={sliderCfg.max}
          step={sliderCfg.step}
          value={[weeklyAmountLocal]}
          onValueChange={(vals) => {
            if (typeof vals[0] === 'number') onWeeklyAmountChange(vals[0]);
          }}
        />
        <div className="flex justify-between font-mono text-xs tabular-nums text-muted-foreground">
          <span>{formatFiat(sliderCfg.min, currency, { decimals: 0 })}</span>
          <span>{formatFiat(sliderCfg.max, currency, { decimals: 0 })}</span>
        </div>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        {limitedHistory
          ? `Showing all ${availableDays} available CoinGecko trading days for ${asset.name}. `
          : 'Based on real historical CoinGecko daily closing prices. '}
        Gains and losses are shown as they happened. Past performance does not guarantee future
        results.
      </p>
    </section>
  );
}
