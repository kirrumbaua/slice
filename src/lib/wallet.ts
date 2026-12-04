'use client';

export interface SolanaWalletProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  publicKey?: { toBase58(): string } | null;
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey?: { toBase58(): string } }>;
  disconnect: () => Promise<void>;
  signAndSendTransaction?: (tx: unknown) => Promise<{ signature: string }>;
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
