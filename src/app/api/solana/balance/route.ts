import { Connection, LAMPORTS_PER_SOL, PublicKey } from '@solana/web3.js';
import { NextRequest, NextResponse } from 'next/server';
import {
  getAssetByMint,
  SPL_TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  USDC_MINT,
} from '@/lib/assets';

interface ParsedTokenAccountInfo {
  mint?: string;
  tokenAmount?: {
    uiAmount?: number | null;
    uiAmountString?: string;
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
        { error: 'Please provide a valid Solana wallet address.' },
        { status: 400 }
      );
    }

    const rpcUrl =
      process.env.SOLANA_MAINNET_RPC_URL?.trim() || 'https://api.mainnet-beta.solana.com';
    const connection = new Connection(rpcUrl, 'confirmed');

    const [lamports, legacyAccounts, token2022Accounts] = await Promise.all([
      connection.getBalance(pubkey, 'confirmed'),
      connection.getParsedTokenAccountsByOwner(pubkey, {
        programId: new PublicKey(SPL_TOKEN_PROGRAM_ID),
      }),
      connection.getParsedTokenAccountsByOwner(pubkey, {
        programId: new PublicKey(TOKEN_2022_PROGRAM_ID),
      }),
    ]);

    const holdingsMap = new Map<string, { symbol: string; name: string; mint: string; balance: number }>();
    let usdcBalance = 0;

    for (const acc of [...legacyAccounts.value, ...token2022Accounts.value]) {
      const parsed = acc.account.data.parsed as { info?: ParsedTokenAccountInfo } | undefined;
      const info = parsed?.info;
      if (!info?.mint) continue;
      const uiBal = Number(info.tokenAmount?.uiAmount ?? 0);
      if (info.mint === USDC_MINT) {
        usdcBalance += uiBal;
        continue;
      }
      const asset = getAssetByMint(info.mint);
      if (!asset || uiBal <= 0) continue;
      const existing = holdingsMap.get(asset.symbol);
      if (existing) {
        existing.balance += uiBal;
      } else {
        holdingsMap.set(asset.symbol, {
          symbol: asset.symbol,
          name: asset.name,
          mint: asset.mint,
          balance: uiBal,
        });
      }
    }

    const holdings = Array.from(holdingsMap.values());

    return NextResponse.json(
      {
        address: pubkey.toBase58(),
        solBalance: lamports / LAMPORTS_PER_SOL,
        usdcBalance,
        holdings,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to fetch Solana wallet balances right now.',
      },
      { status: 502 }
    );
  }
}
