export interface WalletBalanceItem {
  mint: string;
  symbol: string;
  name: string;
  balance: number;
  priceUsd: number;
  valueUsd: number;
  decimals: number;
  change24hPct: number;
  imageUrl?: string | null;
  group: 'rwa' | 'crypto';
}

export interface PayTokenOption {
  mint: string;
  symbol: string;
  label: string;
  balance: number;
  priceUsd: number;
  valueUsd: number;
  decimals: number;
}

export interface WalletDigestResult {
  rwaHoldings: WalletBalanceItem[];
  cryptoHoldings: WalletBalanceItem[];
  rwaTotalUsd: number;
  cryptoAndCashTotalUsd: number;
  grandTotalUsd: number;
  payOptions: PayTokenOption[];
  summarySentence: string;
}

const MIN_VISIBLE_USD = 0.5;
const MIN_PAY_OPTION_USD = 1.0;

export function buildWalletDigest(params: {
  items: WalletBalanceItem[];
  usdcBalance: number;
  realizedPnlUsd?: number | null;
  unrealizedPnlUsd?: number | null;
}): WalletDigestResult {
  const usdcBalance = Math.max(0, Number.isFinite(params.usdcBalance) ? params.usdcBalance : 0);
  const visible = params.items
    .filter((item) => item.balance > 0 && item.valueUsd >= MIN_VISIBLE_USD)
    .sort((a, b) => b.valueUsd - a.valueUsd);

  const rwaHoldings = visible.filter((item) => item.group === 'rwa');
  const cryptoHoldings = visible.filter((item) => item.group === 'crypto');

  const rwaTotalUsd = rwaHoldings.reduce((sum, item) => sum + item.valueUsd, 0);
  const cryptoTotalUsd = cryptoHoldings.reduce((sum, item) => sum + item.valueUsd, 0);
  const cryptoAndCashTotalUsd = cryptoTotalUsd + usdcBalance;
  const grandTotalUsd = rwaTotalUsd + cryptoAndCashTotalUsd;

  const payOptions: PayTokenOption[] = cryptoHoldings
    .filter((item) => item.valueUsd >= MIN_PAY_OPTION_USD && item.priceUsd > 0)
    .slice(0, 6)
    .map((item) => ({
      mint: item.mint,
      symbol: item.symbol,
      label: `${item.name} (${item.symbol})`,
      balance: item.balance,
      priceUsd: item.priceUsd,
      valueUsd: item.valueUsd,
      decimals: item.decimals,
    }));

  const topHolding = visible[0];
  const realized = Number.isFinite(params.realizedPnlUsd ?? NaN) ? (params.realizedPnlUsd as number) : 0;
  const unrealized = Number.isFinite(params.unrealizedPnlUsd ?? NaN)
    ? (params.unrealizedPnlUsd as number)
    : 0;
  const netPnl = realized + unrealized;

  let summarySentence: string;
  if (visible.length === 0 && usdcBalance <= 0.01) {
    summarySentence =
      'This wallet has no tracked holdings yet. Switch to Practice to try a free $1,000 test buy, or add cash to invest.';
  } else if (visible.length === 0) {
    summarySentence = `This wallet holds $${usdcBalance.toFixed(
      2
    )} in ready cash. Pick a stock, treasury, or gold slice to start investing.`;
  } else {
    const shareOfTotal =
      grandTotalUsd > 0 ? Math.round((topHolding.valueUsd / grandTotalUsd) * 100) : 0;
    const pnlPart =
      Math.abs(netPnl) >= 1
        ? ` Net tracked profit is ${netPnl >= 0 ? '+' : '-'}$${Math.abs(netPnl).toLocaleString(
            'en-US',
            { maximumFractionDigits: 0 }
          )}.`
        : '';
    summarySentence = `Holding ${rwaHoldings.length} real-world ${
      rwaHoldings.length === 1 ? 'asset' : 'assets'
    } alongside ${cryptoHoldings.length} crypto ${
      cryptoHoldings.length === 1 ? 'coin' : 'coins'
    }. Largest position is ${topHolding.name} (${shareOfTotal}% of wallet).${pnlPart}`;
  }

  return {
    rwaHoldings,
    cryptoHoldings,
    rwaTotalUsd,
    cryptoAndCashTotalUsd,
    grandTotalUsd,
    payOptions,
    summarySentence,
  };
}
