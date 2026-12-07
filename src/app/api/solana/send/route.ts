import { Connection } from '@solana/web3.js';
import { NextRequest, NextResponse } from 'next/server';

interface SendTxBody {
  signedTransaction?: string;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as SendTxBody;
    const b64 = (body.signedTransaction || '').trim();
    if (!b64 || b64.length < 64) {
      return NextResponse.json(
        { error: 'Missing signed Solana transaction payload.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const rawBytes = Buffer.from(b64, 'base64');
    const rpcUrl =
      process.env.SOLANA_MAINNET_RPC_URL?.trim() || 'https://api.mainnet-beta.solana.com';
    const connection = new Connection(rpcUrl, 'confirmed');

    const signature = await connection.sendRawTransaction(rawBytes, {
      skipPreflight: false,
      preflightCommitment: 'confirmed',
      maxRetries: 3,
    });

    return NextResponse.json(
      {
        signature,
        explorerUrl: `https://solscan.io/tx/${signature}`,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to submit signed transaction to Solana right now.',
      },
      { status: 502, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
