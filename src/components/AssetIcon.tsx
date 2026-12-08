'use client';

import { useState } from 'react';

export interface AssetIconInput {
  symbol?: string;
  name: string;
  imageUrl?: string | null;
  accentHex?: string;
}

type CuratedBrandKey =
  | 'nvidia'
  | 'spacex'
  | 'apple'
  | 'tesla'
  | 'sp500'
  | 'nasdaq'
  | 'google'
  | 'gold-oz'
  | 'gold-etf'
  | 'treasury'
  | 'yield-dollar'
  | 'solana'
  | 'bitcoin'
  | 'jupiter'
  | 'jitosol';

function resolveCuratedKey(asset: AssetIconInput): CuratedBrandKey | null {
  const sym = (asset.symbol || '').trim().toLowerCase();
  const name = asset.name.trim().toLowerCase();

  if (sym === 'nvdax' || sym === 'nvdaon' || sym === 'nvda' || name === 'nvidia') return 'nvidia';
  if (sym === 'spcxx' || sym === 'spcx' || name === 'spacex') return 'spacex';
  if (sym === 'aaplx' || sym === 'aaplon' || sym === 'aapl' || name === 'apple') return 'apple';
  if (sym === 'tslax' || sym === 'tslaon' || sym === 'tsla' || name === 'tesla') return 'tesla';
  if (sym === 'spyx' || sym === 'spy' || name === 's&p 500') return 'sp500';
  if (sym === 'qqqx' || sym === 'qqq' || name === 'nasdaq 100') return 'nasdaq';
  if (sym === 'googlx' || sym === 'googl' || name === 'google') return 'google';
  if (
    sym === 'paxg' ||
    sym === 'xaut0' ||
    sym === 'xaut' ||
    sym === 'xaum' ||
    sym === 'dgld' ||
    sym === 'vnxau' ||
    name === 'gold (1 oz)'
  ) {
    return 'gold-oz';
  }
  if (sym === 'gldx' || name === 'gold etf') return 'gold-etf';
  if (sym === 'usdy' || sym === 'tbllx' || name === 'us treasury yield') return 'treasury';
  if (sym === 'syrupusdc' || name === 'yield dollar') return 'yield-dollar';
  if (sym === 'sol' || name === 'solana') return 'solana';
  if (sym === 'cbbtc' || sym === 'btc' || name === 'bitcoin') return 'bitcoin';
  if (sym === 'jup' || name === 'jupiter') return 'jupiter';
  if (sym === 'jitosol' || name === 'staked solana') return 'jitosol';

  return null;
}

function CuratedVectorGlyph({ brand, size }: { brand: CuratedBrandKey; size: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 40 40',
    fill: 'none',
    xmlns: 'http://www.w3.org/2000/svg',
    className: 'shrink-0 rounded-full',
    'aria-hidden': true as const,
  };

  switch (brand) {
    case 'nvidia':
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="20" fill="#76B900" />
          <path
            d="M10.5 20.4C12.3 15.6 16.5 12.6 21.8 12.6C25.8 12.6 28.8 14.4 30.8 17.1C28.4 16 25.6 15.6 22.8 16.1C18.6 16.9 15.6 19.6 14.8 22.9C16.7 25.1 19.7 26.2 23.2 25.6C25.6 25.2 27.6 23.9 29 22.2C27.5 25.9 23.9 28.2 19.5 28.2C14.7 28.2 11.4 25.1 10.5 20.4Z"
            fill="#FFFFFF"
          />
          <circle cx="21.5" cy="20.6" r="2.7" fill="#FFFFFF" />
        </svg>
      );

    case 'spacex':
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="20" fill="#0A0B0D" />
          <path
            d="M10 27.5C15.5 20.5 22.5 14.5 31.5 11.2"
            stroke="#FFFFFF"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M12.5 13.5L24.5 26.5"
            stroke="#FFFFFF"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'apple':
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="20" fill="#0A0B0D" />
          <path
            d="M23.6 11.3C22.8 12.2 21.5 12.9 20.3 12.8C20.2 11.5 20.8 10.2 21.6 9.3C22.4 8.4 23.8 7.8 24.9 7.8C25 9.1 24.5 10.4 23.6 11.3Z"
            fill="#FFFFFF"
          />
          <path
            d="M27.7 24.9C26.9 26.7 25.8 28.6 24.2 28.6C22.7 28.6 22.2 27.7 20.5 27.7C18.8 27.7 18.2 28.6 16.8 28.6C15.3 28.6 14.1 26.6 13.2 24.7C11.4 20.9 12 15.6 15.6 14.1C17 13.5 18.5 14.1 19.6 14.5C20.2 14.7 20.6 14.8 21.1 14.6C22.2 14.1 23.9 13.4 25.7 14.1C26.6 14.4 27.6 15.1 28.2 16.1C25.5 17.7 26 21.7 28.7 22.8C28.4 23.5 28.1 24.2 27.7 24.9Z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'tesla':
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="20" fill="#CC0000" />
          <path
            d="M10.5 13.8C13.7 12.3 16.8 11.7 20 11.7C23.2 11.7 26.3 12.3 29.5 13.8L28.5 16C25.8 14.8 23.1 14.3 20 14.3C16.9 14.3 14.2 14.8 11.5 16L10.5 13.8Z"
            fill="#FFFFFF"
          />
          <path d="M16.4 16.4H23.6L20 30.2L16.4 16.4Z" fill="#FFFFFF" />
        </svg>
      );

    case 'sp500':
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="20" fill="#0A2540" />
          <rect x="11" y="22" width="4" height="7" rx="1" fill="#FFFFFF" fillOpacity="0.65" />
          <rect x="18" y="17.5" width="4" height="11.5" rx="1" fill="#FFFFFF" fillOpacity="0.85" />
          <rect x="25" y="12.5" width="4" height="16.5" rx="1" fill="#FFFFFF" />
          <path
            d="M11 19L18 14.5L26 10.5"
            stroke="#60A5FA"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'nasdaq':
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="20" fill="#0052FF" />
          <path
            d="M11 25.5L15.6 13.5H19.4L14.8 25.5H11Z"
            fill="#FFFFFF"
          />
          <path
            d="M18.4 13.5H22.2L25.4 22.8L28.6 13.5H31.8L27.1 26.5H23.2L18.4 13.5Z"
            fill="#FFFFFF"
          />
        </svg>
      );

    case 'google':
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="19.25" fill="#FFFFFF" stroke="#DEE1E6" strokeWidth="1.5" />
          <path
            d="M28.8 20.2C28.8 19.5 28.7 18.8 28.6 18.2H20V21.8H24.9C24.7 22.9 24.1 23.9 23.1 24.6V27H26.1C27.8 25.4 28.8 23 28.8 20.2Z"
            fill="#4285F4"
          />
          <path
            d="M20 29C22.5 29 24.6 28.2 26.1 27L23.1 24.6C22.3 25.2 21.2 25.5 20 25.5C17.6 25.5 15.6 23.9 14.9 21.7H11.8V24.1C13.3 27 16.4 29 20 29Z"
            fill="#34A853"
          />
          <path
            d="M14.9 21.7C14.7 21.1 14.6 20.6 14.6 20C14.6 19.4 14.7 18.9 14.9 18.3V15.9H11.8C11.2 17.1 10.8 18.5 10.8 20C10.8 21.5 11.2 22.9 11.8 24.1L14.9 21.7Z"
            fill="#FBBC05"
          />
          <path
            d="M20 14.5C21.4 14.5 22.6 15 23.5 15.9L26.2 13.2C24.6 11.7 22.5 11 20 11C16.4 11 13.3 13 11.8 15.9L14.9 18.3C15.6 16.1 17.6 14.5 20 14.5Z"
            fill="#EA4335"
          />
        </svg>
      );

    case 'gold-oz':
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="20" fill="#C99316" />
          <path d="M13 14.5H27L30 25.5H10L13 14.5Z" fill="#FFFFFF" />
          <path d="M15.4 17.5H24.6L26 22.5H14L15.4 17.5Z" fill="#C99316" fillOpacity="0.28" />
        </svg>
      );

    case 'gold-etf':
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="20" fill="#A6760A" />
          <path d="M15.2 12.5H24.8L26.6 18.5H13.4L15.2 12.5Z" fill="#FFFFFF" />
          <path d="M11.6 21H28.4L30.2 27H9.8L11.6 21Z" fill="#FFFFFF" />
        </svg>
      );

    case 'treasury':
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="20" fill="#0F2A4A" />
          <path d="M20 10.5L29.5 15.5H10.5L20 10.5Z" fill="#FFFFFF" />
          <rect x="12.5" y="17.5" width="2.6" height="8" rx="0.6" fill="#FFFFFF" />
          <rect x="18.7" y="17.5" width="2.6" height="8" rx="0.6" fill="#FFFFFF" />
          <rect x="24.9" y="17.5" width="2.6" height="8" rx="0.6" fill="#FFFFFF" />
          <rect x="10.5" y="27" width="19" height="2.4" rx="0.8" fill="#FFFFFF" />
        </svg>
      );

    case 'yield-dollar':
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="20" fill="#0D6E52" />
          <circle cx="20" cy="20" r="11.5" stroke="#FFFFFF" strokeWidth="1.8" strokeOpacity="0.4" />
          <path
            d="M20 12.5V27.5M23.5 16.5C23.5 15.1 21.9 14.2 20 14.2C18.1 14.2 16.5 15.1 16.5 16.6C16.5 18.2 18.1 19 20 19.5C21.9 20 23.6 20.8 23.6 22.6C23.6 24.3 21.9 25.4 20 25.4C18 25.4 16.4 24.4 16.3 22.9"
            stroke="#FFFFFF"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'solana':
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="20" fill="#0A0B0D" />
          <path d="M13 13.2H29L26.6 16.2H10.6L13 13.2Z" fill="#FFFFFF" />
          <path d="M10.6 18.5H26.6L29 21.5H13L10.6 18.5Z" fill="#FFFFFF" />
          <path d="M13 23.8H29L26.6 26.8H10.6L13 23.8Z" fill="#FFFFFF" />
        </svg>
      );

    case 'bitcoin':
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="20" fill="#F7931A" />
          <path
            d="M17.4 11V13.6M21.2 11V13.6M17.4 26.4V29M21.2 26.4V29M14.5 13.6H21.8C24 13.6 25.5 14.8 25.5 16.7C25.5 18.1 24.6 19.2 23.3 19.6C25 20 26.2 21.3 26.2 23C26.2 25.1 24.4 26.4 22 26.4H14.5M15.8 13.6V26.4M15.8 19.8H21.6"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'jupiter':
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="20" fill="#0F3D3E" />
          <path
            d="M11 16.2C14.8 13.8 25.2 13.8 29 16.2"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M10 20.5C14.6 18.2 25.4 18.2 30 20.5"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M12.5 24.8C16 23 24 23 27.5 24.8"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'jitosol':
      return (
        <svg {...common}>
          <circle cx="20" cy="20" r="20" fill="#14532D" />
          <path
            d="M20 10.5L28.5 20L20 29.5L11.5 20L20 10.5Z"
            stroke="#FFFFFF"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M20 15.2L24.2 20L20 24.8L15.8 20L20 15.2Z" fill="#FFFFFF" />
        </svg>
      );
  }
}

export default function AssetIcon({
  asset,
  size = 28,
}: {
  asset: AssetIconInput;
  size?: number;
}) {
  const [broken, setBroken] = useState(false);
  const curatedKey = resolveCuratedKey(asset);

  if (curatedKey) {
    return <CuratedVectorGlyph brand={curatedKey} size={size} />;
  }

  if (asset.imageUrl && !broken) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={asset.imageUrl}
        alt={`${asset.name} logo`}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        style={{ width: size, height: size }}
        className="shrink-0 rounded-full bg-muted object-cover ring-1 ring-black/8"
      />
    );
  }

  const label = (asset.symbol || asset.name).replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase();
  return (
    <span
      style={{ width: size, height: size }}
      className="flex shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground ring-1 ring-black/8"
      aria-hidden="true"
    >
      {label || 'SL'}
    </span>
  );
}
