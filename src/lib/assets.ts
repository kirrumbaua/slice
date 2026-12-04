export type AssetCategory = 'Tech' | 'Private / Space' | 'Auto / AI' | 'Index ETF' | 'Commodity';

export interface SliceAsset {
  symbol: string;
  name: string;
  coingeckoId: string;
  mint: string;
  decimals: 8;
  tokenProgram: 'token-2022';
  category: AssetCategory;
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

export const ASSETS: readonly SliceAsset[] = [
  {
    symbol: 'NVDAx',
    name: 'Nvidia',
    coingeckoId: 'nvidia-xstock',
    mint: 'Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh',
    decimals: 8,
    tokenProgram: 'token-2022',
    category: 'Tech',
    shortDesc: 'AI chips and data center compute',
    accentHex: '#4F772D',
  },
  {
    symbol: 'SPCXx',
    name: 'SpaceX',
    coingeckoId: 'spacex-xstocks',
    mint: 'Xs3oZwbHvqis4NYcf4YKWmEia2eC84wSiVrcYcTqpH8',
    decimals: 8,
    tokenProgram: 'token-2022',
    category: 'Private / Space',
    shortDesc: 'Orbital launch and Starlink network',
    accentHex: '#1D3557',
  },
  {
    symbol: 'AAPLx',
    name: 'Apple',
    coingeckoId: 'apple-xstock',
    mint: 'XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp',
    decimals: 8,
    tokenProgram: 'token-2022',
    category: 'Tech',
    shortDesc: 'Consumer devices and services',
    accentHex: '#2B2D42',
  },
  {
    symbol: 'TSLAx',
    name: 'Tesla',
    coingeckoId: 'tesla-xstock',
    mint: 'XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB',
    decimals: 8,
    tokenProgram: 'token-2022',
    category: 'Auto / AI',
    shortDesc: 'Electric vehicles, energy, and autonomy',
    accentHex: '#9E2A2B',
  },
  {
    symbol: 'SPYx',
    name: 'S&P 500',
    coingeckoId: 'sp500-xstock',
    mint: 'XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W',
    decimals: 8,
    tokenProgram: 'token-2022',
    category: 'Index ETF',
    shortDesc: '500 largest US public companies',
    accentHex: '#0B6E4F',
  },
  {
    symbol: 'QQQx',
    name: 'Nasdaq 100',
    coingeckoId: 'nasdaq-xstock',
    mint: 'Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ',
    decimals: 8,
    tokenProgram: 'token-2022',
    category: 'Index ETF',
    shortDesc: 'Top 100 Nasdaq growth companies',
    accentHex: '#1E6091',
  },
  {
    symbol: 'GOOGLx',
    name: 'Google',
    coingeckoId: 'alphabet-xstock',
    mint: 'XsCPL9dNWBMvFtTmwcCA5v3xWPSMEBCszbQdiLLq6aN',
    decimals: 8,
    tokenProgram: 'token-2022',
    category: 'Tech',
    shortDesc: 'Search, YouTube, Cloud, and DeepMind',
    accentHex: '#2A6F97',
  },
  {
    symbol: 'GLDx',
    name: 'Gold',
    coingeckoId: 'gold-xstock',
    mint: 'Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re',
    decimals: 8,
    tokenProgram: 'token-2022',
    category: 'Commodity',
    shortDesc: 'Physical gold ETF exposure',
    accentHex: '#9A6B16',
  },
] as const;

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  PHP: {
    code: 'PHP',
    symbol: '₱',
    name: 'Philippine Peso',
    zeroDecimal: false,
    presets: [500, 2500, 10000],
    defaultAmount: 2500,
    weeklySlider: { min: 250, max: 10000, step: 250, defaultValue: 500 },
  },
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
  JPY: {
    code: 'JPY',
    symbol: '¥',
    name: 'Japanese Yen',
    zeroDecimal: true,
    presets: [1500, 7500, 30000],
    defaultAmount: 7500,
    weeklySlider: { min: 500, max: 30000, step: 500, defaultValue: 1500 },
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
};

export const CURRENCY_LIST: CurrencyConfig[] = Object.values(CURRENCIES);

const ASSET_BY_SYMBOL = new Map(ASSETS.map((a) => [a.symbol.toLowerCase(), a]));
const ASSET_BY_ID = new Map(ASSETS.map((a) => [a.coingeckoId.toLowerCase(), a]));
const ASSET_BY_MINT = new Map(ASSETS.map((a) => [a.mint, a]));

export function getAssetBySymbol(symbol: string): SliceAsset | undefined {
  return ASSET_BY_SYMBOL.get(symbol.trim().toLowerCase());
}

export function getAssetById(coingeckoId: string): SliceAsset | undefined {
  return ASSET_BY_ID.get(coingeckoId.trim().toLowerCase());
}

export function getAssetByMint(mint: string): SliceAsset | undefined {
  return ASSET_BY_MINT.get(mint.trim());
}

export function isCurrencyCode(value: string): value is CurrencyCode {
  return Object.prototype.hasOwnProperty.call(CURRENCIES, value);
}
