import { describe, expect, it } from 'vitest';
import {
  IssuerCandidate,
  selectBestIssuer,
} from '@/lib/math/issuerRouter';

describe('Multi-issuer best-price router (selectBestIssuer)', () => {
  it('picks the cheapest liquid 1-oz Gold issuer on buy and excludes 1-gram unit mismatches', () => {
    const candidates: IssuerCandidate[] = [
      {
        id: 'pax-gold',
        symbol: 'PAXG',
        name: 'PAX Gold',
        issuer: 'Paxos Global',
        mint: '5GgRAEmv8ZxF2PR5hY72Qs5x1bnQ6UK2RbTPoqJ3wSwW',
        decimals: 6,
        priceUsd: 3739.08,
        reserveUsd: 179_471,
        volume24hUsd: 431_557,
      },
      {
        id: 'tether-gold-tokens',
        symbol: 'XAUt0',
        name: 'Tether Gold',
        issuer: 'Tether',
        mint: 'AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P',
        decimals: 6,
        priceUsd: 3766.46,
        reserveUsd: 884_316,
        volume24hUsd: 715_162,
      },
      {
        id: 'gold-token-sa-dgld-tokenized-gold',
        symbol: 'DGLD',
        name: 'Digital Gold',
        issuer: 'MKS PAMP',
        mint: 'dg1dmo6NZNagkwB6EAfUeaco6CFXFLRhb1KCrsqXTVz',
        decimals: 9,
        priceUsd: 3786.93,
        reserveUsd: 615_884,
        volume24hUsd: 32_354,
      },
      {
        id: 'vnx-gold',
        symbol: 'VNXAU',
        name: 'VNX Gold',
        issuer: 'VNX',
        mint: '9TPL8droGJ7jThsq4momaoz6uhTcvX2SeMqipoPmNa8R',
        decimals: 9,
        priceUsd: 119.02, // 1-gram unit, not 1 oz
        reserveUsd: 262_118,
        volume24hUsd: 16_703,
      },
    ];

    const result = selectBestIssuer({
      side: 'buy',
      orderUsd: 100,
      referenceUsd: 3762.64,
      candidates,
    });

    expect(result.best?.symbol).toBe('PAXG');
    expect(result.best?.issuer).toBe('Paxos Global');
    expect(result.eligibleCount).toBe(3);
    expect(result.savedPerUnitVsNextUsd).toBeGreaterThan(20);
    expect(result.savedPerUnitVsWorstUsd).toBeGreaterThan(40);
    expect(result.savedOnOrderVsWorstUsd).toBeGreaterThan(1);

    const vnx = result.issuers.find((item) => item.symbol === 'VNXAU');
    expect(vnx?.eligible).toBe(false);
    expect(vnx?.skippedReason).toContain('Different unit size');
  });

  it('skips thin-pool traps like low-depth NVDAon even when spot quote looks cheaper', () => {
    const candidates: IssuerCandidate[] = [
      {
        id: 'nvidia-ondo-tokenized-stock',
        symbol: 'NVDAon',
        name: 'NVIDIA (Ondo)',
        issuer: 'Ondo Finance',
        mint: 'gEGtLTPNQ7jcg25zTetkbmF7teoDLcrfTnQfmn2ondo',
        decimals: 8,
        priceUsd: 125.86, // looks cheap, but almost empty pool
        reserveUsd: 1_629,
        volume24hUsd: 0,
      },
      {
        id: 'nvidia-backpack-securities',
        symbol: 'NVDA',
        name: 'Nvidia (Backpack)',
        issuer: 'Backpack Securities',
        mint: 'NVDAVuiB7hwd3m5Wa1JuHNovPaPG6BH1QNztbKFxNjv',
        decimals: 6,
        priceUsd: 133.94,
        reserveUsd: 939_096,
        volume24hUsd: 1_238_730,
      },
      {
        id: 'nvidia-xstock',
        symbol: 'NVDAx',
        name: 'NVIDIA xStock',
        issuer: 'xStocks',
        mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
        decimals: 8,
        priceUsd: 134.21,
        reserveUsd: 3_963_064,
        volume24hUsd: 7_510_052,
      },
      {
        id: 'nvdia-securitize-tokenized-stock',
        symbol: 'NVDA',
        name: 'NVIDIA (Securitize)',
        issuer: 'Securitize',
        mint: '6yqHep7MGiy3tTkQv54BkjiATGdVszWZCp36j1VPCsF3',
        decimals: 8,
        priceUsd: 0,
        reserveUsd: 0,
        volume24hUsd: 0,
      },
    ];

    const result = selectBestIssuer({
      side: 'buy',
      orderUsd: 50,
      referenceUsd: 133.47,
      candidates,
    });

    expect(result.best?.issuer).toBe('Backpack Securities');
    expect(result.eligibleCount).toBe(2);
    expect(result.skippedCount).toBe(2);

    const ondo = result.issuers.find((i) => i.symbol === 'NVDAon');
    expect(ondo?.eligible).toBe(false);
    expect(ondo?.skippedReason).toMatch(/depth|liquidity/i);
  });

  it('picks the deeper pool automatically on large orders when price impact flips the winner', () => {
    const candidates: IssuerCandidate[] = [
      {
        id: 'nvidia-backpack-securities',
        symbol: 'NVDA',
        name: 'Nvidia (Backpack)',
        issuer: 'Backpack Securities',
        mint: 'NVDAVuiB7hwd3m5Wa1JuHNovPaPG6BH1QNztbKFxNjv',
        decimals: 6,
        priceUsd: 133.94,
        reserveUsd: 200_000,
        volume24hUsd: 1_000_000,
      },
      {
        id: 'nvidia-xstock',
        symbol: 'NVDAx',
        name: 'NVIDIA xStock',
        issuer: 'xStocks',
        mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
        decimals: 8,
        priceUsd: 134.21,
        reserveUsd: 4_000_000,
        volume24hUsd: 7_500_000,
      },
    ];

    // $10,000 order incurs ~9% impact in a $200k pool vs ~0.5% in a $4M pool
    const result = selectBestIssuer({
      side: 'buy',
      orderUsd: 10_000,
      referenceUsd: 133.9,
      candidates,
    });

    expect(result.best?.symbol).toBe('NVDAx');
    expect(result.best?.effectivePriceUsd).toBeLessThan(
      result.issuers.find((i) => i.symbol === 'NVDA')!.effectivePriceUsd
    );
  });

  it('picks the highest net payout issuer when selling', () => {
    const candidates: IssuerCandidate[] = [
      {
        id: 'pax-gold',
        symbol: 'PAXG',
        name: 'PAX Gold',
        issuer: 'Paxos Global',
        mint: '5GgRAEmv8ZxF2PR5hY72Qs5x1bnQ6UK2RbTPoqJ3wSwW',
        decimals: 6,
        priceUsd: 3739.08,
        reserveUsd: 200_000,
        volume24hUsd: 430_000,
      },
      {
        id: 'tether-gold-tokens',
        symbol: 'XAUt0',
        name: 'Tether Gold',
        issuer: 'Tether',
        mint: 'AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P',
        decimals: 6,
        priceUsd: 3779.45,
        reserveUsd: 880_000,
        volume24hUsd: 715_000,
      },
    ];

    const result = selectBestIssuer({
      side: 'sell',
      orderUsd: 200,
      referenceUsd: 3762,
      candidates,
    });

    expect(result.best?.symbol).toBe('XAUt0');
    expect(result.savedPerUnitVsNextUsd).toBeGreaterThan(30);
  });

  it('handles empty candidate lists cleanly without throwing or NaN', () => {
    const result = selectBestIssuer({
      side: 'buy',
      orderUsd: 50,
      referenceUsd: 100,
      candidates: [],
    });

    expect(result.best).toBeNull();
    expect(result.eligibleCount).toBe(0);
    expect(result.savedOnOrderVsWorstUsd).toBe(0);
  });
});
