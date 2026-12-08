'use client';

import { useDeferredValue, useMemo, useState } from 'react';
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

  // Local slider state prevents full-page re-renders during drag
  const [weeklyAmount, setWeeklyAmount] = useState<number>(sliderCfg.defaultValue);
  // Defer Recharts SVG path repaint so slider pointer tracking stays locked at 60fps
  const deferredWeeklyAmount = useDeferredValue(weeklyAmount);

  // Precompute normalized 1-unit DCA series ONCE per prices + fxRate + windowDays
  const unitSim = useMemo(
    () => simulateWeeklyDca(prices, 1, fxRate, windowDays),
    [prices, fxRate, windowDays]
  );

  // O(1) linear scaling for instant, zero-layout-thrash KPI readouts
  const totalSavedLocal = unitSim.totalSavedLocal * weeklyAmount;
  const valueTodayLocal = unitSim.valueTodayLocal * weeklyAmount;
  const differenceLocal = valueTodayLocal - totalSavedLocal;
  const totalShares = unitSim.totalShares * weeklyAmount;
  const isPositive = unitSim.differencePct >= 0;

  // Scaled chart points computed only on deferred value
  const chartPoints = useMemo(() => {
    if (unitSim.points.length < 2) return [];
    return unitSim.points.map((pt) => ({
      timestamp: pt.timestamp,
      dateLabel: pt.dateLabel,
      savedLocal: Number((pt.savedLocal * deferredWeeklyAmount).toFixed(2)),
      valueLocal: Number((pt.valueLocal * deferredWeeklyAmount).toFixed(2)),
    }));
  }, [unitSim.points, deferredWeeklyAmount]);

  const curveColor = isPositive ? 'var(--positive)' : 'var(--destructive)';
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

  const periodContext =
    unitSim.weeksCount > 0 && unitSim.startDateLabel && unitSim.endDateLabel
      ? `${unitSim.startDateLabel} (${formatFiat(
          unitSim.startPriceLocal,
          currency
        )}) to ${unitSim.endDateLabel} (${formatFiat(
          unitSim.endPriceLocal,
          currency
        )}) via CoinGecko daily prices.`
      : 'Real CoinGecko historical daily prices compared against holding cash.';

  return (
    <section aria-label="Weekly savings simulator" className="flex flex-col gap-4">
      <Separator />

      <div className="flex flex-wrap items-start justify-between gap-3 pt-1">
        <div>
          <h2 className="text-balance text-base font-semibold tracking-tight text-foreground sm:text-lg">
            What if you saved{' '}
            <span className="font-mono tabular-nums text-foreground">
              {formatFiat(weeklyAmount, currency, { decimals: 0 })}
            </span>
            /week in {asset.name}?
          </h2>
          <p className="mt-1 text-pretty text-xs text-muted-foreground">{periodContext}</p>
        </div>

        <Tabs
          value={String(windowDays)}
          onValueChange={(v) => onWindowDaysChange(Number(v) as DcaWindowDays)}
        >
          <TabsList className="h-8 rounded-full bg-muted p-0.5">
            {WINDOWS.map((w) => (
              <TabsTrigger
                key={w.days}
                value={String(w.days)}
                className="rounded-full px-3 text-xs font-semibold data-active:bg-background data-active:text-foreground data-active:shadow-xs"
              >
                {w.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      {/* 3 Hairline-Separated Key Figures (instant tabular-nums, zero layout thrash during drag) */}
      <div className="grid grid-cols-1 gap-4 border-y border-border py-3.5 sm:grid-cols-3 sm:divide-x sm:divide-border">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-muted-foreground">Total saved</span>
          <span className="font-mono text-xl font-semibold tabular-nums text-foreground">
            {unitSim.weeksCount > 0
              ? formatFiat(totalSavedLocal, currency, { decimals: fiatDecimals })
              : '...'}
          </span>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            {unitSim.weeksCount > 0 ? `${unitSim.weeksCount} weekly buys` : ''}
          </span>
        </div>

        <div className="flex flex-col gap-0.5 sm:pl-5">
          <span className="text-xs text-muted-foreground">Value today</span>
          <span className="font-mono text-xl font-semibold tabular-nums text-foreground">
            {unitSim.weeksCount > 0
              ? formatFiat(valueTodayLocal, currency, { decimals: fiatDecimals })
              : '...'}
          </span>
          {totalShares > 0 ? (
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {formatShares(totalShares)} {pluralUnit} of {asset.name}
            </span>
          ) : null}
        </div>

        <div className="flex flex-col gap-0.5 sm:pl-5">
          <span className="text-xs text-muted-foreground">Difference vs. cash</span>
          <span
            className={cn(
              'font-mono text-xl font-semibold tabular-nums',
              isPositive ? 'text-positive' : 'text-destructive'
            )}
          >
            {unitSim.weeksCount > 0
              ? `${differenceLocal >= 0 ? '+' : '-'}${formatFiat(
                  Math.abs(differenceLocal),
                  currency,
                  { decimals: fiatDecimals }
                )}`
              : '...'}
          </span>
          {unitSim.weeksCount > 0 ? (
            <span
              className={cn(
                'font-mono text-xs font-medium tabular-nums',
                isPositive ? 'text-positive' : 'text-destructive'
              )}
            >
              {formatPct(unitSim.differencePct)}
            </span>
          ) : null}
        </div>
      </div>

      {/* Chart Area (solid calm fillOpacity, zero gradients per baseline-ui) */}
      <div className="w-full min-w-0">
        {error ? (
          <Alert variant="destructive" className="border-transparent bg-destructive-soft">
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <span>{error}</span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onRetryHistory}
                className="h-8 gap-1.5 rounded-full text-xs font-semibold"
              >
                <RefreshCw className="size-3.5" />
                Retry chart
              </Button>
            </AlertDescription>
          </Alert>
        ) : loading && chartPoints.length < 2 ? (
          <Skeleton className="h-[212px] w-full rounded-2xl" />
        ) : chartPoints.length >= 2 ? (
          <ChartContainer config={chartConfig} className="aspect-auto h-[212px] w-full">
            <AreaChart data={chartPoints} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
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
                    className="rounded-xl border-border bg-popover shadow-md"
                    formatter={(value, name, item) => (
                      <div className="flex w-full items-center justify-between gap-4">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="size-2 shrink-0 rounded-full"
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
                strokeWidth={2}
                fill="var(--color-valueLocal)"
                fillOpacity={0.08}
                isAnimationActive={false}
              />
            </AreaChart>
          </ChartContainer>
        ) : (
          <div className="flex h-[212px] items-center justify-center rounded-2xl bg-secondary text-xs text-muted-foreground">
            Not enough historical price points yet for this window.
          </div>
        )}
      </div>

      {/* Smooth 60fps Weekly Savings Slider */}
      <div className="flex flex-col gap-3 border-t border-border pt-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-muted-foreground">Adjust weekly savings</span>
          <span className="font-mono font-semibold tabular-nums text-foreground">
            {formatFiat(weeklyAmount, currency, { decimals: 0 })} / week
          </span>
        </div>
        <Slider
          aria-label="Adjust weekly savings"
          min={sliderCfg.min}
          max={sliderCfg.max}
          step={sliderCfg.step}
          value={[weeklyAmount]}
          onValueChange={(vals) => {
            if (typeof vals[0] === 'number') setWeeklyAmount(vals[0]);
          }}
        />
        <div className="flex justify-between font-mono text-xs tabular-nums text-muted-foreground">
          <span>{formatFiat(sliderCfg.min, currency, { decimals: 0 })}</span>
          <span>{formatFiat(sliderCfg.max, currency, { decimals: 0 })}</span>
        </div>
      </div>

      <p className="text-pretty text-xs leading-relaxed text-muted-foreground">
        {limitedHistory
          ? `Showing all ${availableDays} available CoinGecko trading days for ${asset.name}. `
          : 'Based on real historical CoinGecko daily closing prices. '}
        Gains and losses are shown as they happened. Past performance does not guarantee future
        results.
      </p>
    </section>
  );
}
