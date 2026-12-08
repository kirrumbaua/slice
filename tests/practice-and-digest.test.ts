import { describe, expect, it } from 'vitest';
import {
  createInitialPracticeAccount,
  executePracticeBuy,
  executePracticeSell,
  sanitizeDecimalInput,
  summarizePracticeAccount,
} from '@/lib/math/practice';
import { buildWalletDigest, WalletBalanceItem } from '@/lib/math/walletDigest';

describe('Decimal input sanitizer (fixes multi-dot NaN bug)', () => {
  it('strips extra decimal points and non-numeric characters safely', () => {
    expect(sanitizeDecimalInput('12..50')).toBe('12.50');
    expect(sanitizeDecimalInput('1.2.3.4')).toBe('1.234');
    expect(sanitizeDecimalInput('$50,250.5')).toBe('50250.5');
    expect(sanitizeDecimalInput('.75')).toBe('0.75');
    expect(sanitizeDecimalInput('abc')).toBe('');
    expect(sanitizeDecimalInput('100')).toBe('100');
  });
});

describe('Instant Practice Account ($1,000 zero-wallet onboarding)', () => {
  it('starts with $1,000 USD cash and executes buy and sell orders accurately', () => {
    const start = createInitialPracticeAccount();
    expect(start.cashUsd).toBe(1000);
    expect(start.positions).toHaveLength(0);

    const buyRes = executePracticeBuy(start, {
      symbol: 'NVDAx',
      name: 'Nvidia',
      mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
      category: 'Stocks',
      spendUsd: 200,
      executionPriceUsd: 134,
      savedUsd: 1.85,
      issuerLabel: 'Backpack Securities',
    });

    expect(buyRes.ok).toBe(true);
    expect(buyRes.account.cashUsd).toBeCloseTo(800, 2);
    expect(buyRes.account.totalSavedUsd).toBeCloseTo(1.85, 2);
    expect(buyRes.account.positions).toHaveLength(1);
    expect(buyRes.account.positions[0].units).toBeCloseTo(200 / 134, 6);

    // Reject overspend cleanly
    const overRes = executePracticeBuy(buyRes.account, {
      symbol: 'AAPLx',
      name: 'Apple',
      mint: 'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp',
      category: 'Stocks',
      spendUsd: 900,
      executionPriceUsd: 348,
      savedUsd: 0,
    });
    expect(overRes.ok).toBe(false);
    expect(overRes.error).toMatch(/enough practice cash/i);

    // Partial sell at higher price records realized gain and restores cash
    const halfUnits = buyRes.account.positions[0].units / 2;
    const sellRes = executePracticeSell(buyRes.account, {
      mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
      unitsToSell: halfUnits,
      executionPriceUsd: 150,
      savedUsd: 0.9,
    });

    expect(sellRes.ok).toBe(true);
    expect(sellRes.account.cashUsd).toBeCloseTo(800 + halfUnits * 150, 2);
    expect(sellRes.account.realizedPnlUsd).toBeGreaterThan(10);
    expect(sellRes.account.totalSavedUsd).toBeCloseTo(2.75, 2);

    const summary = summarizePracticeAccount(sellRes.account, {
      Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh: { priceUsd: 150, change24hPct: 4.2 },
    });
    expect(summary.totalValueUsd).toBeGreaterThan(1020);
    expect(summary.totalGainUsd).toBeGreaterThan(20);
    expect(summary.digestSentence).toContain('Nvidia');
  });
});

describe('Unified Wallet Digest & Pay-With-Any-Token classifier', () => {
  it('separates stocks/treasuries/gold from crypto holdings, lists spendable pay tokens, and writes a plain-English summary', () => {
    const items: WalletBalanceItem[] = [
      {
        mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
        symbol: 'NVDAx',
        name: 'Nvidia',
        balance: 2,
        priceUsd: 135,
        valueUsd: 270,
        decimals: 8,
        change24hPct: 3.4,
        group: 'rwa',
      },
      {
        mint: 'A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6',
        symbol: 'USDY',
        name: 'US Treasury Yield',
        balance: 200,
        priceUsd: 1.16,
        valueUsd: 232,
        decimals: 6,
        change24hPct: 0.02,
        group: 'rwa',
      },
      {
        mint: 'So11111111111111111111111111111111111111112',
        symbol: 'SOL',
        name: 'Solana',
        balance: 4,
        priceUsd: 60,
        valueUsd: 240,
        decimals: 9,
        change24hPct: -2.1,
        group: 'crypto',
      },
      {
        mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
        symbol: 'JUP',
        name: 'Jupiter',
        balance: 500,
        priceUsd: 0.2,
        valueUsd: 100,
        decimals: 6,
        change24hPct: 5.5,
        group: 'crypto',
      },
      {
        mint: 'DUST1111111111111111111111111111111111111111',
        symbol: 'DUST',
        name: 'Tiny Dust',
        balance: 1,
        priceUsd: 0.05,
        valueUsd: 0.05,
        decimals: 6,
        change24hPct: 0,
        group: 'crypto',
      },
    ];

    const digest = buildWalletDigest({
      items,
      usdcBalance: 150,
      realizedPnlUsd: 42.5,
      unrealizedPnlUsd: 18.2,
    });

    expect(digest.rwaHoldings).toHaveLength(2);
    expect(digest.cryptoHoldings).toHaveLength(2); // dust excluded from main view
    expect(digest.rwaTotalUsd).toBeCloseTo(502, 1);
    expect(digest.cryptoAndCashTotalUsd).toBeCloseTo(490, 1);
    expect(digest.payOptions.some((p) => p.symbol === 'JUP')).toBe(true);
    expect(digest.payOptions.some((p) => p.symbol === 'DUST')).toBe(false);
    expect(digest.summarySentence).toContain('Nvidia');
  });
});
