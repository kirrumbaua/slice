import { Connection, LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js';
import { NextRequest, NextResponse } from 'next/server';
import {
  getAssetByMint,
  SOL_MINT,
  SPL_TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  USDC_MINT,
} from '@/lib/assets';
import { getAssetsSnapshot, getCoinGeckoWalletOverview } from '@/lib/coingecko';
import { buildWalletDigest, WalletBalanceItem } from '@/lib/math/walletDigest';

interface ParsedTokenAccountInfo {
  mint?: string;
  tokenAmount?: {
    uiAmount?: number | null;
    decimals?: number;
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { address?: string };
    const rawAddress = (body.address || '').trim();

    let pubkey: PublicKey;
    try {
      pubkey = new PublicKey(rawAddress);
    } catch {
      return NextResponse.json(
        { error: 'Please enter a valid Solana wallet address.' },
        { status: 400 }
      );
    }

    const address = pubkey.toBase58();
    const rpcUrl =
      process.env.SOLANA_MAINNET_RPC_URL?.trim() || 'https://api.mainnet-beta.solana.com';
    const connection = new Connection(rpcUrl, 'confirmed');

    const [rpcResult, cgWallet, snapshot] = await Promise.all([
      Promise.all([
        connection.getBalance(pubkey, 'confirmed'),
        connection.getParsedTokenAccountsByOwner(pubkey, {
          programId: new PublicKey(SPL_TOKEN_PROGRAM_ID),
        }),
        connection.getParsedTokenAccountsByOwner(pubkey, {
          programId: new PublicKey(TOKEN_2022_PROGRAM_ID),
        }),
      ]).catch(() => null),
      getCoinGeckoWalletOverview(address).catch(() => ({
        items: [] as WalletBalanceItem[],
        usdcBalance: 0,
        solBalance: 0,
        realizedPnlUsd: 0,
        unrealizedPnlUsd: 0,
        hasData: false,
      })),
      getAssetsSnapshot().catch(() => null),
    ]);

    const priceByMint = new Map<string, { priceUsd: number; change24hPct: number; imageUrl: string | null }>();
    if (snapshot) {
      for (const a of snapshot.assets) {
        priceByMint.set(a.mint, {
          priceUsd: a.priceUsd,
          change24hPct: a.change24hPct,
          imageUrl: a.imageUrl,
        });
      }
    }

    let solBalance = cgWallet.solBalance;
    let usdcBalance = cgWallet.usdcBalance;
    const mergedByKey = new Map<string, WalletBalanceItem>();

    // Seed with CoinGecko Analyst wallet balances (covers ALL stocks, treasuries, gold, and crypto)
    for (const item of cgWallet.items) {
      const liveMeta = priceByMint.get(item.mint);
      const merged: WalletBalanceItem = {
        ...item,
        change24hPct: liveMeta?.change24hPct ?? item.change24hPct,
        imageUrl: item.imageUrl || liveMeta?.imageUrl || null,
      };
      mergedByKey.set(item.mint || item.symbol, merged);
    }

    // Reconcile fresh real-time RPC balances for SOL, USDC, and curated assets
    const legacyHoldingsMap = new Map<
      string,
      { symbol: string; name: string; mint: string; balance: number }
    >();

    if (rpcResult) {
      const [lamports, legacyAccounts, token2022Accounts] = rpcResult;
      solBalance = lamports / LAMPORTS_PER_SOL;
      usdcBalance = 0;

      if (solBalance > 0) {
        const solPrice = snapshot?.solUsd ?? 0;
        const solMeta = priceByMint.get(SOL_MINT);
        mergedByKey.set(SOL_MINT, {
          mint: SOL_MINT,
          symbol: 'SOL',
          name: 'Solana',
          balance: solBalance,
          priceUsd: solPrice,
          valueUsd: solBalance * solPrice,
          decimals: 9,
          change24hPct: solMeta?.change24hPct ?? 0,
          imageUrl: solMeta?.imageUrl ?? null,
          group: 'crypto',
        });
      }

      for (const acc of [...legacyAccounts.value, ...token2022Accounts.value]) {
        const parsed = acc.account.data.parsed as { info?: ParsedTokenAccountInfo } | undefined;
        const info = parsed?.info;
        if (!info?.mint) continue;
        const uiBal = Number(info.tokenAmount?.uiAmount ?? 0);
        if (uiBal <= 0) continue;

        if (info.mint === USDC_MINT) {
          usdcBalance += uiBal;
          continue;
        }

        const asset = getAssetByMint(info.mint);
        if (!asset) continue;

        const existingLegacy = legacyHoldingsMap.get(asset.symbol);
        if (existingLegacy) {
          existingLegacy.balance += uiBal;
        } else {
          legacyHoldingsMap.set(asset.symbol, {
            symbol: asset.symbol,
            name: asset.name,
            mint: asset.mint,
            balance: uiBal,
          });
        }

        const liveMeta = priceByMint.get(asset.mint);
        const priceUsd = liveMeta?.priceUsd ?? 0;
        const existingMerged = mergedByKey.get(asset.mint);
        mergedByKey.set(asset.mint, {
          mint: asset.mint,
          symbol: asset.symbol,
          name: asset.name,
          balance: uiBal,
          priceUsd: priceUsd > 0 ? priceUsd : existingMerged?.priceUsd ?? 0,
          valueUsd:
            priceUsd > 0 ? uiBal * priceUsd : existingMerged?.valueUsd ?? 0,
          decimals: asset.decimals,
          change24hPct: liveMeta?.change24hPct ?? existingMerged?.change24hPct ?? 0,
          imageUrl: liveMeta?.imageUrl ?? existingMerged?.imageUrl ?? null,
          group: asset.explorerGroup === 'crypto' ? 'crypto' : 'rwa',
        });
      }
    }

    const digest = buildWalletDigest({
      items: Array.from(mergedByKey.values()),
      usdcBalance,
      realizedPnlUsd: cgWallet.realizedPnlUsd,
      unrealizedPnlUsd: cgWallet.unrealizedPnlUsd,
    });

    // Keep backwards-compatible holdings list populated even if RPC rate-limited
    const holdings =
      legacyHoldingsMap.size > 0
        ? Array.from(legacyHoldingsMap.values())
        : digest.rwaHoldings.map((item) => ({
            symbol: item.symbol,
            name: item.name,
            mint: item.mint,
            balance: item.balance,
          }));

    return NextResponse.json(
      {
        address,
        solBalance,
        usdcBalance,
        holdings,
        rwaHoldings: digest.rwaHoldings,
        cryptoHoldings: digest.cryptoHoldings,
        rwaTotalUsd: digest.rwaTotalUsd,
        cryptoAndCashTotalUsd: digest.cryptoAndCashTotalUsd,
        grandTotalUsd: digest.grandTotalUsd,
        payOptions: digest.payOptions,
        realizedPnlUsd: cgWallet.realizedPnlUsd,
        unrealizedPnlUsd: cgWallet.unrealizedPnlUsd,
        summarySentence: digest.summarySentence,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to load wallet balances right now.',
      },
      { status: 502 }
    );
  }
}
