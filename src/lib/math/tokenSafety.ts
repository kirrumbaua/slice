export type SafetyLevel = 'safe' | 'caution' | 'risky';
export type CheckStatus = 'good' | 'warn' | 'risk';

export interface SafetyCheckItem {
  id: 'depth' | 'controls' | 'holders' | 'activity';
  label: string;
  status: CheckStatus;
  detail: string;
}

export interface TokenSafetyResult {
  level: SafetyLevel;
  headline: string;
  summary: string;
  checks: SafetyCheckItem[];
}

export interface TokenSafetyInput {
  orderUsd: number;
  reserveUsd: number;
  poolAgeDays: number | null;
  mintAuthorityEnabled: boolean | null;
  freezeAuthorityEnabled: boolean | null;
  top10HolderPct: number | null;
  recentBuysCount: number;
  recentSellsCount: number;
  isRegulatedAsset: boolean;
}

export function evaluateTokenSafety(input: TokenSafetyInput): TokenSafetyResult {
  const orderUsd = Math.max(0, Number.isFinite(input.orderUsd) ? input.orderUsd : 0);
  const reserveUsd = Math.max(0, Number.isFinite(input.reserveUsd) ? input.reserveUsd : 0);
  const checks: SafetyCheckItem[] = [];

  // 1. Pool depth vs order size
  const depthRatio = orderUsd > 0 ? reserveUsd / orderUsd : reserveUsd;
  if (reserveUsd >= 100_000 && depthRatio >= 25) {
    checks.push({
      id: 'depth',
      label: 'Market depth',
      status: 'good',
      detail: 'Plenty of active liquidity for your order size.',
    });
  } else if (reserveUsd >= 15_000 && depthRatio >= 8) {
    checks.push({
      id: 'depth',
      label: 'Market depth',
      status: 'warn',
      detail: 'Moderate liquidity. Larger orders may move the price.',
    });
  } else {
    checks.push({
      id: 'depth',
      label: 'Market depth',
      status: 'risk',
      detail: 'Very thin liquidity. Even small orders risk steep price swings.',
    });
  }

  // 2. Issuer supply and freeze controls
  if (input.isRegulatedAsset) {
    checks.push({
      id: 'controls',
      label: 'Issuer controls',
      status: 'good',
      detail: 'Standard regulated issuer controls for backed real-world assets.',
    });
  } else if (input.mintAuthorityEnabled === false && input.freezeAuthorityEnabled === false) {
    checks.push({
      id: 'controls',
      label: 'Supply lock',
      status: 'good',
      detail: 'No one can print extra coins or freeze your wallet balance.',
    });
  } else if (input.mintAuthorityEnabled === true || input.freezeAuthorityEnabled === true) {
    const canMint = input.mintAuthorityEnabled === true;
    const canFreeze = input.freezeAuthorityEnabled === true;
    const detail =
      canMint && canFreeze
        ? 'The creator can still print new coins or freeze transfers.'
        : canFreeze
        ? 'The creator can still freeze transfers on this coin.'
        : 'The creator can still mint additional supply.';
    checks.push({
      id: 'controls',
      label: 'Supply lock',
      status: canFreeze ? 'risk' : 'warn',
      detail,
    });
  } else {
    checks.push({
      id: 'controls',
      label: 'Supply lock',
      status: 'warn',
      detail: 'Control permissions are not verified yet for this token.',
    });
  }

  // 3. Holder concentration
  const top10 = input.top10HolderPct;
  if (input.isRegulatedAsset) {
    checks.push({
      id: 'holders',
      label: 'Holder spread',
      status: 'good',
      detail: 'Custody and exchange vaults commonly hold large balances.',
    });
  } else if (typeof top10 === 'number' && Number.isFinite(top10)) {
    if (top10 <= 35) {
      checks.push({
        id: 'holders',
        label: 'Holder spread',
        status: 'good',
        detail: `Top 10 wallets hold ${top10.toFixed(0)}%, spread broadly.`,
      });
    } else if (top10 <= 55) {
      checks.push({
        id: 'holders',
        label: 'Holder spread',
        status: 'warn',
        detail: `Top 10 wallets hold ${top10.toFixed(0)}% of supply.`,
      });
    } else {
      checks.push({
        id: 'holders',
        label: 'Holder spread',
        status: 'risk',
        detail: `Concentrated ownership: top 10 wallets hold ${top10.toFixed(0)}%.`,
      });
    }
  } else {
    checks.push({
      id: 'holders',
      label: 'Holder spread',
      status: 'warn',
      detail: 'Holder breakdown is currently unavailable.',
    });
  }

  // 4. Recent trading balance & pool age
  const totalTrades = Math.max(0, input.recentBuysCount) + Math.max(0, input.recentSellsCount);
  const sellShare = totalTrades > 0 ? input.recentSellsCount / totalTrades : 0.5;
  const isVeryNewPool = typeof input.poolAgeDays === 'number' && input.poolAgeDays < 7;

  if (totalTrades >= 6 && sellShare >= 0.72) {
    checks.push({
      id: 'activity',
      label: 'Recent trading',
      status: isVeryNewPool ? 'risk' : 'warn',
      detail: `Mostly selling right now (${input.recentSellsCount} sells vs ${input.recentBuysCount} buys).`,
    });
  } else if (isVeryNewPool) {
    checks.push({
      id: 'activity',
      label: 'Recent trading',
      status: 'warn',
      detail: 'Newly launched market with less than a week of history.',
    });
  } else {
    checks.push({
      id: 'activity',
      label: 'Recent trading',
      status: 'good',
      detail:
        totalTrades > 0
          ? `Active two-way trading (${input.recentBuysCount} buys, ${input.recentSellsCount} sells).`
          : 'Established trading market.',
    });
  }

  const riskCount = checks.filter((c) => c.status === 'risk').length;
  const warnCount = checks.filter((c) => c.status === 'warn').length;

  if (riskCount >= 2 || (riskCount === 1 && checks.find((c) => c.id === 'depth')?.status === 'risk')) {
    return {
      level: 'risky',
      headline: 'High caution advised',
      summary: 'Thin depth or open creator controls make this coin risky for everyday buyers.',
      checks,
    };
  }

  if (riskCount === 1 || warnCount >= 2) {
    return {
      level: 'caution',
      headline: 'Review before buying',
      summary: 'A few signals need attention before putting real money into this coin.',
      checks,
    };
  }

  return {
    level: 'safe',
    headline: 'Looks healthy to trade',
    summary: 'Deep market liquidity and clean trading signals for your order size.',
    checks,
  };
}
