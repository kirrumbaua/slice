'use client';

import { Globe, Wallet } from 'lucide-react';
import { CURRENCIES, CURRENCY_LIST, CurrencyCode } from '@/lib/assets';
import { shortenAddress } from '@/lib/wallet';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import SliceMark from './SliceMark';

export interface WalletBalances {
  solBalance: number;
  usdcBalance: number;
  holdings: Array<{ symbol: string; name: string; mint: string; balance: number }>;
}

interface TopBarProps {
  currency: CurrencyCode;
  onCurrencyChange: (next: CurrencyCode) => void;
  walletAddress: string | null;
  walletBalances: WalletBalances | null;
  walletConnecting: boolean;
  onWalletClick: () => void;
  onWalletDisconnect: () => void;
}

export default function TopBar({
  currency,
  onCurrencyChange,
  walletAddress,
  walletBalances,
  walletConnecting,
  onWalletClick,
  onWalletDisconnect,
}: TopBarProps) {
  const activeCurrency = CURRENCIES[currency];

  return (
    <header className="sticky top-0 z-30 w-full border-b border-border bg-background/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <SliceMark size={24} />
          <span className="text-[21px] font-extrabold leading-none tracking-[-0.04em] text-foreground">
            slice
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Select value={currency} onValueChange={(v) => onCurrencyChange(v as CurrencyCode)}>
            <SelectTrigger
              aria-label="Local currency"
              className="data-[size=default]:h-9 gap-1.5 border-border bg-card px-3 font-mono text-xs font-medium text-foreground hover:bg-secondary/70"
            >
              <Globe className="size-3.5 text-muted-foreground" />
              <SelectValue>
                {activeCurrency.code} ({activeCurrency.symbol})
              </SelectValue>
            </SelectTrigger>
            <SelectContent position="popper" align="end" className="w-56">
              <SelectGroup>
                <SelectLabel>Display currency</SelectLabel>
                {CURRENCY_LIST.map((item) => (
                  <SelectItem key={item.code} value={item.code} className="text-xs">
                    <span className="font-mono font-semibold">{item.code}</span>
                    <span className="text-muted-foreground">
                      ({item.symbol}) {item.name.split(' ').slice(-1)[0]}
                    </span>
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>

          {walletAddress ? (
            <Button
              type="button"
              variant="secondary"
              onClick={onWalletDisconnect}
              title="Click to disconnect Solana wallet"
              className="h-9 gap-2 border border-primary/30 bg-primary/10 px-3 text-xs font-semibold text-primary hover:bg-primary/15"
            >
              <span className="size-1.5 rounded-full bg-primary" />
              <span className="font-mono tabular-nums">{shortenAddress(walletAddress)}</span>
              {walletBalances ? (
                <span className="hidden font-mono tabular-nums text-foreground sm:inline">
                  ${walletBalances.usdcBalance.toFixed(2)} USDC
                </span>
              ) : null}
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              disabled={walletConnecting}
              onClick={onWalletClick}
              className="h-9 gap-1.5 border-border bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-secondary"
            >
              <Wallet className="size-3.5 text-muted-foreground" />
              <span className="sm:hidden">{walletConnecting ? '...' : 'Wallet'}</span>
              <span className="hidden sm:inline">
                {walletConnecting ? 'Connecting...' : 'Connect Wallet'}
              </span>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
