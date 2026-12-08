export type AssetCategory =
  | 'Tech'
  | 'Private / Space'
  | 'Auto / AI'
  | 'Index ETF'
  | 'Commodity'
  | 'US Treasury'
  | 'Crypto';

export type ExplorerGroupId = 'stocks' | 'treasuries' | 'gold' | 'crypto';

export interface SliceAsset {
  symbol: string;
  name: string;
  coingeckoId: string;
  rwaId?: string;
  mint: string;
  decimals: number;
  tokenProgram: 'token-2022' | 'spl' | 'native';
  category: AssetCategory;
  explorerGroup: ExplorerGroupId;
  featuredInGroup: boolean;
  isRegulatedAsset: boolean;
  unitLabel: 'share' | 'oz' | 'coin';
  shortDesc: string;
  accentHex: string;
}

export type CurrencyCode = 'PHP' | 'USD' | 'EUR' | 'INR' | 'BRL' | 'NGN' | 'JPY' | 'SGD';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  name: string;
  zeroDecimal: boolean;
  presets: [number, number, number];
  defaultAmount: number;
  weeklySlider: {
    min: number;
    max: number;
    step: number;
    defaultValue: number;
  };
}

export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const SOL_MINT = 'So11111111111111111111111111111111111111112';
export const SPL_TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
export const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

// Core 8 Token-2022 xStocks (kept exported for Blink routes and existing compatibility)
export const ASSETS: readonly SliceAsset[] = [
  {
    symbol: 'NVDAx',
    name: 'Nvidia',
    coingeckoId: 'nvidia-xstock',
    rwaId: 'nvidia',
    mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
    decimals: 8,
    tokenProgram: 'token-2022',
    category: 'Tech',
    explorerGroup: 'stocks',
    featuredInGroup: true,
    isRegulatedAsset: true,
    unitLabel: 'share',
    shortDesc: 'AI chips and data center compute',
    accentHex: '#4F772D',
  },
  {
    symbol: 'SPCXx',
    name: 'SpaceX',
    coingeckoId: 'spacex-xstocks',
    rwaId: 'spacex',
    mint: 'Xs3oZwbHvqis4NYcf4YKWmEia2eC84wSiVrcYcTqpH8',
    decimals: 8,
    tokenProgram: 'token-2022',
    category: 'Private / Space',
    explorerGroup: 'stocks',
    featuredInGroup: true,
    isRegulatedAsset: true,
    unitLabel: 'share',
    shortDesc: 'Orbital launch and Starlink network',
    accentHex: '#1D3557',
  },
  {
    symbol: 'AAPLx',
    name: 'Apple',
    coingeckoId: 'apple-xstock',
    rwaId: 'apple',
    mint: 'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp',
    decimals: 8,
    tokenProgram: 'token-2022',
    category: 'Tech',
    explorerGroup: 'stocks',
    featuredInGroup: true,
    isRegulatedAsset: true,
    unitLabel: 'share',
    shortDesc: 'Consumer devices and services',
    accentHex: '#2B2D42',
  },
  {
    symbol: 'TSLAx',
    name: 'Tesla',
    coingeckoId: 'tesla-xstock',
    rwaId: 'tesla',
    mint: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB',
    decimals: 8,
    tokenProgram: 'token-2022',
    category: 'Auto / AI',
    explorerGroup: 'stocks',
    featuredInGroup: true,
    isRegulatedAsset: true,
    unitLabel: 'share',
    shortDesc: 'Electric vehicles, energy, and autonomy',
    accentHex: '#9E2A2B',
  },
  {
    symbol: 'SPYx',
    name: 'S&P 500',
    coingeckoId: 'sp500-xstock',
    rwaId: 'spdr-s-p-500-etf-trust',
    mint: 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W',
    decimals: 8,
    tokenProgram: 'token-2022',
    category: 'Index ETF',
    explorerGroup: 'treasuries',
    featuredInGroup: true,
    isRegulatedAsset: true,
    unitLabel: 'share',
    shortDesc: '500 largest US public companies',
    accentHex: '#0B6E4F',
  },
  {
    symbol: 'QQQx',
    name: 'Nasdaq 100',
    coingeckoId: 'nasdaq-xstock',
    rwaId: 'invesco-qqq-etf',
    mint: 'Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ',
    decimals: 8,
    tokenProgram: 'token-2022',
    category: 'Index ETF',
    explorerGroup: 'treasuries',
    featuredInGroup: true,
    isRegulatedAsset: true,
    unitLabel: 'share',
    shortDesc: 'Top 100 Nasdaq growth companies',
    accentHex: '#1E6091',
  },
  {
    symbol: 'GOOGLx',
    name: 'Google',
    coingeckoId: 'alphabet-xstock',
    rwaId: 'alphabet-class-a',
    mint: 'XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN',
    decimals: 8,
    tokenProgram: 'token-2022',
    category: 'Tech',
    explorerGroup: 'stocks',
    featuredInGroup: false,
    isRegulatedAsset: true,
    unitLabel: 'share',
    shortDesc: 'Search, YouTube, Cloud, and DeepMind',
    accentHex: '#2A6F97',
  },
  {
    symbol: 'GLDx',
    name: 'Gold ETF',
    coingeckoId: 'gold-xstock',
    mint: 'Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re',
    decimals: 8,
    tokenProgram: 'token-2022',
    category: 'Commodity',
    explorerGroup: 'gold',
    featuredInGroup: true,
    isRegulatedAsset: true,
    unitLabel: 'share',
    shortDesc: 'Fractional physical gold ETF shares',
    accentHex: '#9A6B16',
  },
] as const;

// Additional curated Treasuries, 1-oz Multi-Issuer Gold, and core Solana Crypto
const EXTRA_CATALOG_ASSETS: readonly SliceAsset[] = [
  {
    symbol: 'USDY',
    name: 'US Treasury Yield',
    coingeckoId: 'ondo-us-dollar-yield',
    mint: 'A1KLoBrKBde8Ty9qtNQUtq3C2ortoC3u7twggz7sEto6',
    decimals: 6,
    tokenProgram: 'spl',
    category: 'US Treasury',
    explorerGroup: 'treasuries',
    featuredInGroup: true,
    isRegulatedAsset: true,
    unitLabel: 'share',
    shortDesc: 'Short-term US Treasuries and bank deposits by Ondo',
    accentHex: '#1E4E79',
  },
  {
    symbol: 'syrupUSDC',
    name: 'Yield Dollar',
    coingeckoId: 'syrupusdc',
    mint: 'AvZZF1YaZDziPY2RCK4oJrRVrbN3mTD9NL24hPeaZeUj',
    decimals: 6,
    tokenProgram: 'spl',
    category: 'US Treasury',
    explorerGroup: 'treasuries',
    featuredInGroup: true,
    isRegulatedAsset: true,
    unitLabel: 'share',
    shortDesc: 'Institutional yield-bearing US dollar token',
    accentHex: '#256D5C',
  },
  {
    symbol: 'PAXG',
    name: 'Gold (1 oz)',
    coingeckoId: 'pax-gold',
    rwaId: 'gold',
    mint: '5GgRAEmv8ZxF2PR5hY72Qs5x1bnQ6UK2RbTPoqJ3wSwW',
    decimals: 6,
    tokenProgram: 'spl',
    category: 'Commodity',
    explorerGroup: 'gold',
    featuredInGroup: true,
    isRegulatedAsset: true,
    unitLabel: 'oz',
    shortDesc: 'Physical 1-oz gold compared across Paxos, Tether, and MKS PAMP',
    accentHex: '#B6801C',
  },
  {
    symbol: 'SOL',
    name: 'Solana',
    coingeckoId: 'solana',
    mint: SOL_MINT,
    decimals: 9,
    tokenProgram: 'native',
    category: 'Crypto',
    explorerGroup: 'crypto',
    featuredInGroup: true,
    isRegulatedAsset: false,
    unitLabel: 'coin',
    shortDesc: 'Native Solana network currency',
    accentHex: '#5B46C8',
  },
  {
    symbol: 'cbBTC',
    name: 'Bitcoin',
    coingeckoId: 'coinbase-wrapped-btc',
    mint: 'cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij',
    decimals: 8,
    tokenProgram: 'spl',
    category: 'Crypto',
    explorerGroup: 'crypto',
    featuredInGroup: true,
    isRegulatedAsset: true,
    unitLabel: 'coin',
    shortDesc: '1:1 Coinbase-backed Bitcoin on Solana',
    accentHex: '#C26D1F',
  },
  {
    symbol: 'JUP',
    name: 'Jupiter',
    coingeckoId: 'jupiter-exchange-solana',
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    decimals: 6,
    tokenProgram: 'spl',
    category: 'Crypto',
    explorerGroup: 'crypto',
    featuredInGroup: true,
    isRegulatedAsset: false,
    unitLabel: 'coin',
    shortDesc: 'Leading Solana swap routing protocol',
    accentHex: '#1C806A',
  },
  {
    symbol: 'JitoSOL',
    name: 'Staked Solana',
    coingeckoId: 'jito-staked-sol',
    mint: 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn',
    decimals: 9,
    tokenProgram: 'spl',
    category: 'Crypto',
    explorerGroup: 'crypto',
    featuredInGroup: true,
    isRegulatedAsset: false,
    unitLabel: 'coin',
    shortDesc: 'Liquid staked Solana earning network rewards',
    accentHex: '#3B6E4C',
  },
] as const;

export const CATALOG_ASSETS: readonly SliceAsset[] = [
  ...EXTRA_CATALOG_ASSETS.filter((a) => a.explorerGroup === 'gold' || a.explorerGroup === 'treasuries'),
  ...ASSETS,
  ...EXTRA_CATALOG_ASSETS.filter((a) => a.explorerGroup !== 'gold' && a.explorerGroup !== 'treasuries'),
];

export const EXPLORER_GROUPS: ReadonlyArray<{ id: ExplorerGroupId; label: string }> = [
  { id: 'stocks', label: 'Stocks' },
  { id: 'treasuries', label: 'Treasuries & ETFs' },
  { id: 'gold', label: 'Gold' },
  { id: 'crypto', label: 'Crypto' },
];

// Known competing issuer mints so portfolio views classify them as Real-World Assets
export const KNOWN_RWA_MINTS = new Set<string>([
  ...CATALOG_ASSETS.filter((a) => a.explorerGroup !== 'crypto').map((a) => a.mint),
  'gEGtLTPNQ7jcg25zTetkbmF7teoDLcrfTnQfmn2ondo', // NVDAon
  'NVDAVuiB7hwd3m5Wa1JuHNovPaPG6BH1QNztbKFxNjv', // NVDA Backpack
  '6yqHep7MGiy3tTkQv54BkjiATGdVszWZCp36j1VPCsF3', // NVDA Securitize
  'AymATz4TCL9sWNEEV9Kvyz45CHVhDZ6kUgjTJPzLpU9P', // XAUt0
  '5aLhp9VnUEKcsdtkfsf2DUgpJfomx7GmYVny24dHUZoB', // XAUM
  'dg1dmo6NZNagkwB6EAfUeaco6CFXFLRhb1KCrsqXTVz', // DGLD
  '9TPL8droGJ7jThsq4momaoz6uhTcvX2SeMqipoPmNa8R', // VNXAU
  'XsqBC5tcVQLYt8wqGCHRnAUUecbRYXoJCReD6w7QEKp', // TBLLx
]);

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  USD: {
    code: 'USD',
    symbol: '$',
    name: 'US Dollar',
    zeroDecimal: false,
    presets: [10, 50, 250],
    defaultAmount: 50,
    weeklySlider: { min: 5, max: 250, step: 5, defaultValue: 10 },
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    name: 'Euro',
    zeroDecimal: false,
    presets: [10, 50, 200],
    defaultAmount: 50,
    weeklySlider: { min: 5, max: 200, step: 5, defaultValue: 10 },
  },
  SGD: {
    code: 'SGD',
    symbol: 'S$',
    name: 'Singapore Dollar',
    zeroDecimal: false,
    presets: [15, 75, 300],
    defaultAmount: 75,
    weeklySlider: { min: 10, max: 300, step: 10, defaultValue: 20 },
  },
  JPY: {
    code: 'JPY',
    symbol: '¥',
    name: 'Japanese Yen',
    zeroDecimal: true,
    presets: [1500, 7500, 30000],
    defaultAmount: 7500,
    weeklySlider: { min: 500, max: 30000, step: 500, defaultValue: 1500 },
  },
  PHP: {
    code: 'PHP',
    symbol: '₱',
    name: 'Philippine Peso',
    zeroDecimal: false,
    presets: [500, 2500, 10000],
    defaultAmount: 2500,
    weeklySlider: { min: 250, max: 10000, step: 250, defaultValue: 500 },
  },
  INR: {
    code: 'INR',
    symbol: '₹',
    name: 'Indian Rupee',
    zeroDecimal: false,
    presets: [500, 2500, 10000],
    defaultAmount: 2500,
    weeklySlider: { min: 250, max: 15000, step: 250, defaultValue: 1000 },
  },
  BRL: {
    code: 'BRL',
    symbol: 'R$',
    name: 'Brazilian Real',
    zeroDecimal: false,
    presets: [50, 250, 1000],
    defaultAmount: 250,
    weeklySlider: { min: 25, max: 1000, step: 25, defaultValue: 50 },
  },
  NGN: {
    code: 'NGN',
    symbol: '₦',
    name: 'Nigerian Naira',
    zeroDecimal: false,
    presets: [10000, 50000, 250000],
    defaultAmount: 50000,
    weeklySlider: { min: 5000, max: 250000, step: 5000, defaultValue: 15000 },
  },
};

export const CURRENCY_LIST: CurrencyConfig[] = Object.values(CURRENCIES);

const CATALOG_BY_SYMBOL = new Map(CATALOG_ASSETS.map((a) => [a.symbol.toLowerCase(), a]));
const CATALOG_BY_ID = new Map(CATALOG_ASSETS.map((a) => [a.coingeckoId.toLowerCase(), a]));
const CATALOG_BY_MINT = new Map(CATALOG_ASSETS.map((a) => [a.mint, a]));

export function getAssetBySymbol(symbol: string): SliceAsset | undefined {
  return CATALOG_BY_SYMBOL.get(symbol.trim().toLowerCase());
}

export function getAssetById(coingeckoId: string): SliceAsset | undefined {
  return CATALOG_BY_ID.get(coingeckoId.trim().toLowerCase());
}

export function getAssetByMint(mint: string): SliceAsset | undefined {
  return CATALOG_BY_MINT.get(mint.trim());
}

export function isCurrencyCode(value: string): value is CurrencyCode {
  return Object.prototype.hasOwnProperty.call(CURRENCIES, value);
}
