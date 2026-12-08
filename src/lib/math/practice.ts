export interface PracticePosition {
  mint: string;
  symbol: string;
  name: string;
  category: string;
  units: number;
  avgCostUsd: number;
  issuerLabel?: string;
}

export interface PracticeTradeRecord {
  id: string;
  side: 'buy' | 'sell';
  symbol: string;
  name: string;
  mint: string;
  units: number;
  priceUsd: number;
  totalUsd: number;
  savedUsd: number;
  issuerLabel?: string;
  timestamp: number;
}

export interface PracticeAccount {
  cashUsd: number;
  startingCashUsd: number;
  realizedPnlUsd: number;
  totalSavedUsd: number;
  positions: PracticePosition[];
  trades: PracticeTradeRecord[];
}

export const INITIAL_PRACTICE_CASH_USD = 1000;
export const PRACTICE_STORAGE_KEY = 'slice_practice_account_v1';

export function sanitizeDecimalInput(raw: string): string {
  const stripped = raw.replace(/[^0-9.]/g, '');
  if (!stripped) return '';
  const firstDot = stripped.indexOf('.');
  let normalized = stripped;
  if (firstDot !== -1) {
    const before = stripped.slice(0, firstDot);
    const after = stripped.slice(firstDot + 1).replace(/\./g, '');
    normalized = `${before || '0'}.${after}`;
  }
  return normalized;
}

export function createInitialPracticeAccount(
  startingCashUsd = INITIAL_PRACTICE_CASH_USD
): PracticeAccount {
  return {
    cashUsd: startingCashUsd,
    startingCashUsd,
    realizedPnlUsd: 0,
    totalSavedUsd: 0,
    positions: [],
    trades: [],
  };
}

export function executePracticeBuy(
  account: PracticeAccount,
  order: {
    symbol: string;
    name: string;
    mint: string;
    category: string;
    spendUsd: number;
    executionPriceUsd: number;
    savedUsd: number;
    issuerLabel?: string;
    now?: number;
  }
): { ok: boolean; account: PracticeAccount; trade?: PracticeTradeRecord; error?: string } {
  const spendUsd = Number.isFinite(order.spendUsd) ? order.spendUsd : 0;
  const priceUsd = Number.isFinite(order.executionPriceUsd) ? order.executionPriceUsd : 0;

  if (spendUsd <= 0) {
    return { ok: false, account, error: 'Enter an amount greater than zero.' };
  }
  if (priceUsd <= 0) {
    return { ok: false, account, error: 'Live price is still loading. Try again in a moment.' };
  }
  if (spendUsd > account.cashUsd + 0.005) {
    return {
      ok: false,
      account,
      error: `Not enough practice cash left ($${account.cashUsd.toFixed(2)} available).`,
    };
  }

  const units = spendUsd / priceUsd;
  const savedUsd = Math.max(0, Number.isFinite(order.savedUsd) ? order.savedUsd : 0);
  const existing = account.positions.find((p) => p.mint === order.mint);

  let nextPositions: PracticePosition[];
  if (existing) {
    const combinedUnits = existing.units + units;
    const weightedAvg =
      (existing.units * existing.avgCostUsd + units * priceUsd) / combinedUnits;
    nextPositions = account.positions.map((p) =>
      p.mint === order.mint
        ? {
            ...p,
            units: combinedUnits,
            avgCostUsd: weightedAvg,
            issuerLabel: order.issuerLabel || p.issuerLabel,
          }
        : p
    );
  } else {
    nextPositions = [
      ...account.positions,
      {
        mint: order.mint,
        symbol: order.symbol,
        name: order.name,
        category: order.category,
        units,
        avgCostUsd: priceUsd,
        issuerLabel: order.issuerLabel,
      },
    ];
  }

  const trade: PracticeTradeRecord = {
    id: `pr_${(order.now ?? Date.now()).toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    side: 'buy',
    symbol: order.symbol,
    name: order.name,
    mint: order.mint,
    units,
    priceUsd,
    totalUsd: spendUsd,
    savedUsd,
    issuerLabel: order.issuerLabel,
    timestamp: order.now ?? Date.now(),
  };

  return {
    ok: true,
    trade,
    account: {
      ...account,
      cashUsd: Math.max(0, Number((account.cashUsd - spendUsd).toFixed(4))),
      totalSavedUsd: Number((account.totalSavedUsd + savedUsd).toFixed(4)),
      positions: nextPositions,
      trades: [trade, ...account.trades].slice(0, 40),
    },
  };
}

export function executePracticeSell(
  account: PracticeAccount,
  order: {
    mint: string;
    unitsToSell: number;
    executionPriceUsd: number;
    savedUsd: number;
    now?: number;
  }
): { ok: boolean; account: PracticeAccount; trade?: PracticeTradeRecord; error?: string } {
  const existing = account.positions.find((p) => p.mint === order.mint);
  if (!existing || existing.units <= 0) {
    return { ok: false, account, error: 'You do not hold this asset in your practice account yet.' };
  }

  const units = Number.isFinite(order.unitsToSell) ? order.unitsToSell : 0;
  const priceUsd = Number.isFinite(order.executionPriceUsd) ? order.executionPriceUsd : 0;
  if (units <= 0) {
    return { ok: false, account, error: 'Enter a share amount greater than zero.' };
  }
  if (priceUsd <= 0) {
    return { ok: false, account, error: 'Live exit price is still loading. Try again.' };
  }
  if (units > existing.units + 1e-8) {
    return {
      ok: false,
      account,
      error: `You only own ${existing.units.toFixed(4)} ${existing.symbol} in practice mode.`,
    };
  }

  const clampedUnits = Math.min(units, existing.units);
  const proceedsUsd = clampedUnits * priceUsd;
  const costBasisUsd = clampedUnits * existing.avgCostUsd;
  const realizedGain = proceedsUsd - costBasisUsd;
  const savedUsd = Math.max(0, Number.isFinite(order.savedUsd) ? order.savedUsd : 0);
  const remainingUnits = existing.units - clampedUnits;

  const nextPositions =
    remainingUnits <= 1e-8
      ? account.positions.filter((p) => p.mint !== order.mint)
      : account.positions.map((p) =>
          p.mint === order.mint ? { ...p, units: remainingUnits } : p
        );

  const trade: PracticeTradeRecord = {
    id: `pr_${(order.now ?? Date.now()).toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    side: 'sell',
    symbol: existing.symbol,
    name: existing.name,
    mint: existing.mint,
    units: clampedUnits,
    priceUsd,
    totalUsd: proceedsUsd,
    savedUsd,
    issuerLabel: existing.issuerLabel,
    timestamp: order.now ?? Date.now(),
  };

  return {
    ok: true,
    trade,
    account: {
      ...account,
      cashUsd: Number((account.cashUsd + proceedsUsd).toFixed(4)),
      realizedPnlUsd: Number((account.realizedPnlUsd + realizedGain).toFixed(4)),
      totalSavedUsd: Number((account.totalSavedUsd + savedUsd).toFixed(4)),
      positions: nextPositions,
      trades: [trade, ...account.trades].slice(0, 40),
    },
  };
}

export function summarizePracticeAccount(
  account: PracticeAccount,
  livePricesByMint: Record<string, { priceUsd: number; change24hPct: number }>
): {
  investedValueUsd: number;
  totalValueUsd: number;
  totalGainUsd: number;
  totalGainPct: number;
  digestSentence: string;
} {
  let investedValueUsd = 0;
  let topPositionName = '';
  let topPositionValue = -1;

  for (const pos of account.positions) {
    const livePrice = livePricesByMint[pos.mint]?.priceUsd || pos.avgCostUsd;
    const val = pos.units * livePrice;
    investedValueUsd += val;
    if (val > topPositionValue) {
      topPositionValue = val;
      topPositionName = pos.name;
    }
  }

  const totalValueUsd = account.cashUsd + investedValueUsd;
  const totalGainUsd = totalValueUsd - account.startingCashUsd;
  const totalGainPct =
    account.startingCashUsd > 0 ? (totalGainUsd / account.startingCashUsd) * 100 : 0;

  let digestSentence: string;
  if (account.positions.length === 0) {
    digestSentence =
      'You have full practice cash ready. Buy your first slice of Nvidia, Gold, or US Treasuries with zero risk.';
  } else {
    const dirWord = totalGainUsd >= 0 ? 'up' : 'down';
    const gainAbs = Math.abs(totalGainUsd).toFixed(2);
    const savedPart =
      account.totalSavedUsd >= 0.05
        ? ` and avoided $${account.totalSavedUsd.toFixed(2)} in markups`
        : '';
    digestSentence = `Your ${account.positions.length} ${
      account.positions.length === 1 ? 'slice is' : 'slices are'
    } ${dirWord} $${gainAbs} (${totalGainPct >= 0 ? '+' : ''}${totalGainPct.toFixed(
      1
    )}%), led by ${topPositionName}${savedPart}.`;
  }

  return {
    investedValueUsd,
    totalValueUsd,
    totalGainUsd,
    totalGainPct,
    digestSentence,
  };
}
