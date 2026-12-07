'use client';

import { VersionedTransaction } from '@solana/web3.js';

export interface SolanaWalletProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  publicKey?: { toBase58(): string } | null;
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey?: { toBase58(): string } }>;
  disconnect: () => Promise<void>;
  signTransaction?: (tx: VersionedTransaction) => Promise<VersionedTransaction>;
  signAndSendTransaction?: (
    tx: VersionedTransaction,
    opts?: { skipPreflight?: boolean; maxRetries?: number }
  ) => Promise<{ signature: string } | string>;
}

declare global {
  interface Window {
    solana?: SolanaWalletProvider;
    phantom?: { solana?: SolanaWalletProvider };
    solflare?: SolanaWalletProvider;
  }
}

export function detectSolanaProvider(): {
  provider: SolanaWalletProvider;
  label: 'Phantom' | 'Solflare' | 'Solana Wallet';
} | null {
  if (typeof window === 'undefined') return null;

  const phantom = window.phantom?.solana || (window.solana?.isPhantom ? window.solana : undefined);
  if (phantom) {
    return { provider: phantom, label: 'Phantom' };
  }

  const solflare = window.solflare || (window.solana?.isSolflare ? window.solana : undefined);
  if (solflare) {
    return { provider: solflare, label: 'Solflare' };
  }

  if (window.solana) {
    return { provider: window.solana, label: 'Solana Wallet' };
  }

  return null;
}

export function shortenAddress(address: string): string {
  if (address.length <= 10) return address;
  return `${address.slice(0, 4)}...${address.slice(-4)}`;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

export async function executeSignedSwap(
  provider: SolanaWalletProvider,
  swapTransactionBase64: string
): Promise<{ signature: string; explorerUrl: string }> {
  const tx = VersionedTransaction.deserialize(base64ToUint8Array(swapTransactionBase64));

  try {
    if (typeof provider.signAndSendTransaction === 'function') {
      const result = await provider.signAndSendTransaction(tx, {
        skipPreflight: false,
        maxRetries: 3,
      });
      const signature = typeof result === 'string' ? result : result?.signature;
      if (signature) {
        return { signature, explorerUrl: `https://solscan.io/tx/${signature}` };
      }
    }

    if (typeof provider.signTransaction === 'function') {
      const signed = await provider.signTransaction(tx);
      const signedB64 = uint8ArrayToBase64(signed.serialize());
      const res = await fetch('/api/solana/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signedTransaction: signedB64 }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        signature?: string;
        explorerUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.signature) {
        throw new Error(data.error || 'Unable to broadcast signed transaction on Solana.');
      }
      return {
        signature: data.signature,
        explorerUrl: data.explorerUrl || `https://solscan.io/tx/${data.signature}`,
      };
    }

    throw new Error('Connected wallet does not support signing Solana transactions.');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/reject|cancel|denied|4001/i.test(msg)) {
      throw new Error('Transaction cancelled in wallet.');
    }
    throw err instanceof Error ? err : new Error(msg);
  }
}
