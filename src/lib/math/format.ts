import { CURRENCIES, CurrencyCode } from '@/lib/assets';

export interface FormatFiatOptions {
  decimals?: number;
  signed?: boolean;
}

export function formatFiat(
  amount: number,
  currency: CurrencyCode,
  options: FormatFiatOptions = {}
): string {
  const cfg = CURRENCIES[currency] ?? CURRENCIES.USD;
  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe);

  let maxDigits: number;
  let minDigits: number;

  if (typeof options.decimals === 'number' && Number.isFinite(options.decimals)) {
    const clamped = Math.min(6, Math.max(0, Math.round(options.decimals)));
    minDigits = clamped;
    maxDigits = clamped;
  } else if (cfg.zeroDecimal) {
    if (abs > 0 && abs < 1) {
      minDigits = 2;
      maxDigits = 2;
    } else {
      minDigits = 0;
      maxDigits = 0;
    }
  } else if (abs > 0 && abs < 0.001) {
    minDigits = 6;
    maxDigits = 6;
  } else if (abs >= 0.001 && abs < 0.01) {
    minDigits = 4;
    maxDigits = 4;
  } else if (abs >= 0.01 && abs < 1 && Math.abs(abs * 100 - Math.round(abs * 100)) > 1e-4) {
    minDigits = 2;
    maxDigits = 4;
  } else if (abs >= 1000 && Math.abs(abs - Math.round(abs)) < 1e-6) {
    minDigits = 0;
    maxDigits = 0;
  } else {
    minDigits = 2;
    maxDigits = 2;
  }

  if (minDigits > maxDigits) {
    minDigits = maxDigits;
  }

  const formattedNumber = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: minDigits,
    maximumFractionDigits: maxDigits,
  }).format(abs);

  const prefix = safe < 0 ? '-' : options.signed && safe > 0 ? '+' : '';
  return `${prefix}${cfg.symbol}${formattedNumber}`;
}

export function formatShares(shares: number): string {
  if (!Number.isFinite(shares) || shares <= 0) return '0';
  if (shares < 0.01) {
    return shares.toFixed(5).replace(/0+$/, '').replace(/\.$/, '');
  }
  if (shares < 1) {
    return shares.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
  }
  if (shares < 100) {
    return shares.toFixed(2);
  }
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(shares);
}

export function formatPct(pct: number, decimals = 2): string {
  const safe = Number.isFinite(pct) ? pct : 0;
  const clamped = Math.min(4, Math.max(0, Math.round(decimals)));
  const sign = safe > 0 ? '+' : '';
  return `${sign}${safe.toFixed(clamped)}%`;
}
