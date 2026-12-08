'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, ExternalLink, Globe, LogOut, Sparkles, Wallet } from 'lucide-react';
import { cn } from 'cn';
import { CURRENCIES, CURRENCY_LIST, CurrencyCode } from '@/lib/assets';
import { PayTokenOption, WalletBalanceItem } from '@/lib/math/walletDigest';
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
export type AccountMode = 'practice' | 'wallet';

export interface WalletBalances {
  address?: string;
  solBalance: number;
  usdcBalance: number;
  holdings: Array<{ symbol: string; name: string; mint: string; balance: number }>;
  rwaHoldings?: WalletBalanceItem[];
  cryptoHoldings?: WalletBalanceItem[];
  rwaTotalUsd?: number;
  cryptoAndCashTotalUsd?: number;
  grandTotalUsd?: number;
  payOptions?: PayTokenOption[];
  realizedPnlUsd?: number;
  unrealizedPnlUsd?: number;
  summarySentence?: string;
}

interface TopBarProps {
  activeView: SliceViewTab;
  onSelectView: (next: SliceViewTab) => void;
  accountMode: AccountMode;
  onAccountModeChange: (next: AccountMode) => void;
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
  accountMode,
  onAccountModeChange,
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
  const [walletMenuOpen, setWalletMenuOpen] = useState(false);
  const [copiedAddr, setCopiedAddr] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!walletMenuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setWalletMenuOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setWalletMenuOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [walletMenuOpen]);

  async function handleCopyAddress() {
    if (!walletAddress) return;
    try {
      await navigator.clipboard.writeText(walletAddress);
      setCopiedAddr(true);
      window.setTimeout(() => setCopiedAddr(false), 1800);
    } catch {
      // Clipboard blocked
    }
  }

  return (
    <header className="sticky top-0 z-30 w-full border-b border-border bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          <button
            type="button"
            onClick={() => onSelectView('trade')}
            className="flex shrink-0 cursor-pointer items-center gap-1.5 outline-none focus-visible:ring-2 focus-visible:ring-ring/60 sm:gap-2"
          >
            <SliceMark size={22} />
            <span className="text-lg font-extrabold leading-none tracking-[-0.03em] text-foreground sm:text-xl">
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
                'cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors',
                activeView === 'trade'
                  ? 'bg-secondary text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <span className="sm:hidden">Buy</span>
              <span className="hidden sm:inline">Buy &amp; Check</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectView('portfolio')}
              aria-current={activeView === 'portfolio' ? 'page' : undefined}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors',
                activeView === 'portfolio'
                  ? 'bg-secondary text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <span>My Money</span>
              {holdingsCount > 0 ? (
                <span className="rounded bg-primary/15 px-1.5 py-0.5 font-mono text-xs leading-none font-bold text-primary">
                  {holdingsCount}
                </span>
              ) : null}
            </button>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Practice / Real Wallet Switcher */}
          <div
            role="group"
            aria-label="Account mode"
            className="hidden items-center gap-0.5 rounded-lg border border-border bg-card p-0.5 md:flex"
          >
            <button
              type="button"
              onClick={() => onAccountModeChange('practice')}
              aria-pressed={accountMode === 'practice'}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                accountMode === 'practice'
                  ? 'bg-primary/15 text-primary'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Sparkles className="size-3.5" />
              Practice
            </button>
            <button
              type="button"
              onClick={() => onAccountModeChange('wallet')}
              aria-pressed={accountMode === 'wallet'}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                accountMode === 'wallet'
                  ? 'bg-secondary text-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Wallet className="size-3.5" />
              Real Wallet
            </button>
          </div>

          <Select value={currency} onValueChange={(v) => onCurrencyChange(v as CurrencyCode)}>
            <SelectTrigger
              aria-label="Local currency"
              className="data-[size=default]:h-9 gap-1 border-border bg-card px-2.5 font-mono text-xs font-medium text-foreground hover:bg-secondary/70 sm:gap-1.5 sm:px-3"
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
            <div ref={menuRef} className="relative">
              <Button
                type="button"
                variant="secondary"
                aria-expanded={walletMenuOpen}
                aria-haspopup="menu"
                onClick={() => setWalletMenuOpen((prev) => !prev)}
                className="h-9 gap-1.5 border border-primary/30 bg-primary/10 px-2.5 text-xs font-semibold text-primary hover:bg-primary/15 sm:px-3"
              >
                <Wallet className="size-3.5" />
                <span className="font-mono tabular-nums">{shortenAddress(walletAddress)}</span>
                {walletBalances ? (
                  <span className="hidden font-mono tabular-nums text-foreground lg:inline">
                    ${walletBalances.usdcBalance.toFixed(2)}
                  </span>
                ) : null}
                <ChevronDown className="size-3.5 opacity-80" />
              </Button>

              {walletMenuOpen ? (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-52 rounded-xl border border-border bg-popover p-1.5 shadow-lg"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleCopyAddress}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-foreground hover:bg-secondary"
                  >
                    {copiedAddr ? (
                      <Check className="size-3.5 text-primary" />
                    ) : (
                      <Copy className="size-3.5 text-muted-foreground" />
                    )}
                    {copiedAddr ? 'Address copied' : 'Copy wallet address'}
                  </button>
                  <a
                    role="menuitem"
                    href={`https://solscan.io/account/${walletAddress}`}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setWalletMenuOpen(false)}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-foreground hover:bg-secondary"
                  >
                    <ExternalLink className="size-3.5 text-muted-foreground" />
                    View on Solscan
                  </a>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setWalletMenuOpen(false);
                      onWalletDisconnect();
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-destructive hover:bg-destructive/10"
                  >
                    <LogOut className="size-3.5" />
                    Disconnect wallet
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              disabled={walletConnecting}
              onClick={onWalletClick}
              className="h-9 gap-1.5 border-border bg-card px-2.5 text-xs font-semibold text-foreground hover:bg-secondary sm:px-3.5"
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
