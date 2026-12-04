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
    ? 'bg-[#0B6E4F]'
    : marketHours.status === 'weekend'
    ? 'bg-[#B02514]'
    : 'bg-[#B56B14]';

  const pillBg = marketHours.isRegularHours
    ? 'bg-[#ECF7F2] text-[#0B6E4F] border-[#CBE6DA]'
    : 'bg-[#FDF4E3] text-[#8A4F0E] border-[#EED9B1]';

  return (
    <header className="w-full border-b border-[#E7E4DC] bg-[#FAF9F6]/95 backdrop-blur-xs sm:sticky sm:top-0 sm:z-30">
      <div className="mx-auto max-w-[920px] px-4 py-3 sm:px-6 sm:py-3.5">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <SliceMark size={26} />
            <span className="text-[19px] font-bold tracking-[-0.03em] text-[#141716] sm:text-[20px]">
              Slice
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <div
              className={`hidden items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium sm:inline-flex ${pillBg}`}
              title="New York Stock Exchange regular trading hours (9:30 AM to 4:00 PM ET)"
            >
              <span className={`h-2 w-2 rounded-full ${dotClass}`} />
              <span>{marketHours.label}</span>
              <span className="inline-flex items-center gap-1 opacity-85">
                <Clock className="h-3 w-3" />
                <span className="tabular-nums">{marketHours.nextChangeText}</span>
              </span>
            </div>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                aria-label="Local currency"
                aria-haspopup="listbox"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((v) => !v)}
                className="slice-press inline-flex h-9 items-center gap-1.5 rounded-full border border-[#D9D5CB] bg-white px-3 text-xs font-semibold text-[#141716] hover:border-[#BDB8AC]"
              >
                <Globe className="h-3.5 w-3.5 text-[#5C635F]" />
                <span>
                  {activeCurrency.code} ({activeCurrency.symbol})
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-[#5C635F] transition-transform duration-150 ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {menuOpen ? (
                <div
                  role="listbox"
                  aria-label="Choose local currency"
                  className="absolute right-0 z-40 mt-1.5 w-48 rounded-2xl border border-[#E7E4DC] bg-white p-1.5 shadow-[0_8px_24px_rgba(20,23,22,0.08)]"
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
                            ? 'bg-[#ECF7F2] font-semibold text-[#0B6E4F]'
                            : 'text-[#141716] hover:bg-[#FAF9F6]'
                        }`}
                      >
                        <span>
                          <span className="font-mono font-semibold">{item.code}</span>{' '}
                          <span className="text-[#5C635F]">({item.symbol})</span>
                        </span>
                        {selected ? (
                          <Check className="h-3.5 w-3.5 text-[#0B6E4F]" />
                        ) : (
                          <span className="truncate pl-2 text-[11px] text-[#5C635F]">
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
                className="slice-press inline-flex h-9 items-center gap-1.5 rounded-full border border-[#CBE6DA] bg-[#ECF7F2] px-3 text-xs font-semibold text-[#0B6E4F] hover:bg-[#E0F2EA]"
              >
                <Wallet className="h-3.5 w-3.5" />
                <span className="font-mono tabular-nums">{shortenAddress(walletAddress)}</span>
                {walletBalances ? (
                  <span className="hidden font-mono tabular-nums text-[#141716] sm:inline">
                    ${walletBalances.usdcBalance.toFixed(2)} USDC
                  </span>
                ) : null}
              </button>
            ) : (
              <button
                type="button"
                disabled={walletConnecting}
                onClick={onWalletClick}
                className="slice-press inline-flex h-9 items-center gap-1.5 rounded-full border border-[#D9D5CB] bg-white px-3 text-xs font-semibold text-[#141716] hover:border-[#0B6E4F] hover:text-[#0B6E4F] disabled:opacity-60"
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

        {/* Compact single-line Wall Street hours pill on mobile */}
        <div className="mt-2 sm:hidden">
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${pillBg}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
            <span>{marketHours.label}</span>
            <span className="inline-flex items-center gap-1 opacity-85">
              <Clock className="h-3 w-3" />
              <span className="tabular-nums">{marketHours.nextChangeText}</span>
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
