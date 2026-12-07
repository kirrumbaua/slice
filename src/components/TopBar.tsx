'use client';

import { Globe, Wallet } from 'lucide-react';
import { cn } from 'cn';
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

export type SliceViewTab = 'trade' | 'portfolio';

export interface WalletBalances {
  address?: string;
  solBalance: number;
  usdcBalance: number;
  holdings: Array<{ symbol: string; name: string; mint: string; balance: number }>;
}

interface TopBarProps {
  activeView: SliceViewTab;
  onSelectView: (next: SliceViewTab) => void;
  holdingsCount: number;
  currency: CurrencyCode;
  onCurrencyChange: (next: CurrencyCode) => void;
  walletAddress: string | null;
  walletBalances: WalletBalances | null;
  walletConnecting: boolean;
  onWalletClick: () => void;
  onWalletDisconnect: () => void;
}

export default function TopBar({
  activeView,
  onSelectView,
  holdingsCount,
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
      <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-5">
          <button
            type="button"
            onClick={() => onSelectView('trade')}
            className="flex shrink-0 cursor-pointer items-center gap-1.5 outline-none sm:gap-2.5"
          >
            <SliceMark size={22} />
            <span className="text-[18px] font-extrabold leading-none tracking-[-0.04em] text-foreground sm:text-[21px]">
              slice
            </span>
          </button>

          <nav
            aria-label="Primary navigation"
            className="flex shrink-0 items-center gap-0.5 rounded-lg border border-border bg-card p-0.5 sm:gap-1"
          >
            <button
              type="button"
              onClick={() => onSelectView('trade')}
              aria-current={activeView === 'trade' ? 'page' : undefined}
              className={cn(
                'cursor-pointer whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition-colors sm:px-3 sm:text-xs',
                activeView === 'trade'
                  ? 'bg-secondary text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Trade
            </button>
            <button
              type="button"
              onClick={() => onSelectView('portfolio')}
              aria-current={activeView === 'portfolio' ? 'page' : undefined}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold transition-colors sm:gap-1.5 sm:px-3 sm:text-xs',
                activeView === 'portfolio'
                  ? 'bg-secondary text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <span className="sm:hidden">Portfolio</span>
              <span className="hidden sm:inline">My Portfolio</span>
              {holdingsCount > 0 ? (
                <span className="rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] leading-none font-bold text-primary">
                  {holdingsCount}
                </span>
              ) : null}
            </button>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <Select value={currency} onValueChange={(v) => onCurrencyChange(v as CurrencyCode)}>
            <SelectTrigger
              aria-label="Local currency"
              className="data-[size=default]:h-8 gap-1 border-border bg-card px-2 font-mono text-[11px] font-medium text-foreground hover:bg-secondary/70 sm:data-[size=default]:h-9 sm:gap-1.5 sm:px-3 sm:text-xs"
            >
              <Globe className="hidden size-3.5 text-muted-foreground sm:block" />
              <SelectValue>
                <span className="sm:hidden">{activeCurrency.code}</span>
                <span className="hidden sm:inline">
                  {activeCurrency.code} ({activeCurrency.symbol})
                </span>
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
              className="h-8 gap-1.5 border border-primary/30 bg-primary/10 px-2 text-[11px] font-semibold text-primary hover:bg-primary/15 sm:h-9 sm:gap-2 sm:px-3 sm:text-xs"
            >
              <Wallet className="size-3.5" />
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
              className="h-8 gap-1 border-border bg-card px-2.5 text-[11px] font-semibold text-foreground hover:bg-secondary sm:h-9 sm:gap-1.5 sm:px-3.5 sm:text-xs"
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
