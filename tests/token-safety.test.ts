import { describe, expect, it } from 'vitest';
import { evaluateTokenSafety } from '@/lib/math/tokenSafety';

describe('Plain-English Solana token safety check (evaluateTokenSafety)', () => {
  it('returns safe verdict for a deep liquid open-market token with locked supply controls and balanced trading', () => {
    const result = evaluateTokenSafety({
      orderUsd: 100,
      reserveUsd: 3_100_000,
      poolAgeDays: 420,
      mintAuthorityEnabled: false,
      freezeAuthorityEnabled: false,
      top10HolderPct: 24,
      recentBuysCount: 16,
      recentSellsCount: 14,
      isRegulatedAsset: false,
    });

    expect(result.level).toBe('safe');
    expect(result.checks).toHaveLength(4);
    expect(result.checks.every((c) => c.status === 'good')).toBe(true);
    // Ensure plain consumer language with zero chain jargon
    const allText = `${result.headline} ${result.summary} ${result.checks.map((c) => `${c.label} ${c.detail}`).join(' ')}`;
    expect(allText).not.toMatch(/mint_authority|freeze_authority|Token-2022|SPL|gt_score/i);
  });

  it('flags risky verdict when pool depth is dangerously thin, supply can be frozen, and heavy selling dominates', () => {
    const result = evaluateTokenSafety({
      orderUsd: 500,
      reserveUsd: 1_200,
      poolAgeDays: 1,
      mintAuthorityEnabled: true,
      freezeAuthorityEnabled: true,
      top10HolderPct: 78,
      recentBuysCount: 3,
      recentSellsCount: 22,
      isRegulatedAsset: false,
    });

    expect(result.level).toBe('risky');
    const warnOrRisk = result.checks.filter((c) => c.status !== 'good');
    expect(warnOrRisk.length).toBeGreaterThanOrEqual(3);
  });

  it('explains issuer controls calmly instead of falsely flagging regulated stocks or treasuries as scams', () => {
    const result = evaluateTokenSafety({
      orderUsd: 100,
      reserveUsd: 3_900_000,
      poolAgeDays: 180,
      mintAuthorityEnabled: true,
      freezeAuthorityEnabled: true,
      top10HolderPct: 65,
      recentBuysCount: 12,
      recentSellsCount: 10,
      isRegulatedAsset: true,
    });

    expect(result.level).toBe('safe');
    const controlCheck = result.checks.find((c) => c.id === 'controls');
    expect(controlCheck?.status).toBe('good');
    expect(controlCheck?.detail.toLowerCase()).toContain('regulated');
  });

  it('returns caution when recent trading is mostly selling or pool is brand new', () => {
    const result = evaluateTokenSafety({
      orderUsd: 100,
      reserveUsd: 65_000,
      poolAgeDays: 2,
      mintAuthorityEnabled: false,
      freezeAuthorityEnabled: false,
      top10HolderPct: 48,
      recentBuysCount: 4,
      recentSellsCount: 18,
      isRegulatedAsset: false,
    });

    expect(result.level).toBe('caution');
  });
});
