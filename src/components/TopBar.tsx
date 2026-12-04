'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Clock, Globe, Wallet } from 'lucide-react';
import { CURRENCIES, CURRENCY_LIST, CurrencyCode } from '@/lib/assets';
import { MarketHoursInfo } from '@/lib/math/fairPrice';
import { shortenAddress } from '@/lib/wallet';
import SliceMark from './SliceMark';

export interface WalletBalances {
  solBalance: number;
  usdcBalance: number;
  holdings: Array<{ symbol: string; name: string; mint: string; balance: number }>;
}

interface TopBarProps {
  marketHours: MarketHoursInfo;
  currency: CurrencyCode;
  onCurrencyChange: (next: CurrencyCode) => void;
  walletAddress: string | null;
  walletBalances: WalletBalances | null;
  walletConnecting: boolean;
  onWalletClick: () => void;
  onWalletDisconnect: () => void;
}

export default function TopBar({
  marketHours,
  currency,
  onCurrencyChange,
  walletAddress,
  walletBalances,
  walletConnecting,
  onWalletClick,
  onWalletDisconnect,
}: TopBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const activeCurrency = CURRENCIES[currency];

  const dotClass = marketHours.isRegularHours
    ? 'bg-[#A3F000]'
    : marketHours.status === 'weekend'
    ? 'bg-[#FF635C]'
    : 'bg-[#F5B32E]';

  const pillTone = marketHours.isRegularHours
    ? 'bg-[#A3F000]/10 text-[#C8FA5F] border-[#A3F000]/25'
    : marketHours.status === 'weekend'
    ? 'bg-[#FF635C]/10 text-[#FF9B96] border-[#FF635C]/25'
    : 'bg-[#F5B32E]/10 text-[#F7CA6B] border-[#F5B32E]/25';

  return (
    <header className="w-full border-b border-[#1D2028] bg-[#090A0C]/92 backdrop-blur-md sm:sticky sm:top-0 sm:z-30">
      <div className="mx-auto max-w-[1200px] px-4 py-3 sm:px-6 sm:py-3.5">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <SliceMark size={26} />
            <span className="text-[22px] font-extrabold leading-none tracking-[-0.04em] text-[#F5F6F7]">
              slice
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <div
              className={`hidden items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium sm:inline-flex ${pillTone}`}
              title="New York Stock Exchange regular trading hours (9:30 AM to 4:00 PM ET)"
            >
              <span className={`h-2 w-2 rounded-full ${dotClass}`} />
              <span>{marketHours.label}</span>
              <span className="inline-flex items-center gap-1 opacity-85">
                <Clock className="h-3 w-3" />
                <span className="font-mono tabular-nums">{marketHours.nextChangeText}</span>
              </span>
            </div>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                aria-label="Local currency"
                aria-haspopup="listbox"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
                className="slice-press inline-flex h-9 items-center gap-1.5 rounded-full border border-[#262B34] bg-[#121418] px-3 text-xs font-semibold text-[#F5F6F7] hover:border-[#3C4352]"
              >
                <Globe className="h-3.5 w-3.5 text-[#98A0AC]" />
                <span className="font-mono">
                  {activeCurrency.code} ({activeCurrency.symbol})
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[#98A0AC] transition-transform duration-150 ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {menuOpen ? (
                <div
                  role="listbox"
                  aria-label="Choose local currency"
                  className="absolute right-0 z-40 mt-2 w-52 rounded-2xl border border-[#262B34] bg-[#121418] p-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.55)]"
                >
                  {CURRENCY_LIST.map((item) => {
                    const selected = item.code === currency;
                    return (
                      <button
                        key={item.code}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => {
                          onCurrencyChange(item.code);
                          setMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                          selected
                            ? 'bg-[#A3F000]/14 font-semibold text-[#A3F000]'
                            : 'text-[#F5F6F7] hover:bg-[#1B1F27]'
                        }`}
                      >
                        <span>
                          <span className="font-mono font-semibold">{item.code}</span>{' '}
                          <span className="text-[#98A0AC]">({item.symbol})</span>
                        </span>
                        {selected ? (
                          <Check className="h-3.5 w-3.5 text-[#A3F000]" />
                        ) : (
                          <span className="truncate pl-2 text-[11px] text-[#98A0AC]">
                            {item.name.split(' ').slice(-1)[0]}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            {walletAddress ? (
              <button
                type="button"
                onClick={onWalletDisconnect}
                title="Click to disconnect Solana wallet"
                className="slice-press inline-flex h-9 items-center gap-1.5 rounded-full border border-[#A3F000]/35 bg-[#A3F000]/12 px-3 text-xs font-semibold text-[#A3F000] hover:bg-[#A3F000]/20"
              >
                <Wallet className="h-3.5 w-3.5" />
                <span className="font-mono tabular-nums">{shortenAddress(walletAddress)}</span>
                {walletBalances ? (
                  <span className="hidden font-mono tabular-nums text-[#F5F6F7] sm:inline">
                    ${walletBalances.usdcBalance.toFixed(2)} USDC
                  </span>
                ) : null}
              </button>
            ) : (
              <button
                type="button"
                disabled={walletConnecting}
                onClick={onWalletClick}
                className="slice-press inline-flex h-9 items-center gap-1.5 rounded-full border border-[#2A303B] bg-[#161920] px-3.5 text-xs font-semibold text-[#F5F6F7] hover:border-[#A3F000] hover:text-[#A3F000] disabled:opacity-60"
              >
                <Wallet className="h-3.5 w-3.5" />
                <span className="sm:hidden">{walletConnecting ? '...' : 'Wallet'}</span>
                <span className="hidden sm:inline">
                  {walletConnecting ? 'Connecting...' : 'Connect Wallet'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Compact single-line Wall Street status pill on mobile */}
        <div className="mt-2 sm:hidden">
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${pillTone}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
            <span>{marketHours.label}</span>
            <span className="inline-flex items-center gap-1 opacity-85">
              <Clock className="h-3 w-3" />
              <span className="font-mono tabular-nums">{marketHours.nextChangeText}</span>
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
