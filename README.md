# Slice

Fair-price fractional US stocks and Gold on Solana, priced in your local currency.

Slice lets everyday users buy, sell, and track fractional shares of Nvidia, SpaceX, Apple, Tesla, S&P 500, Nasdaq 100, Google, and Gold across 8 global currencies (USD, EUR, SGD, JPY, PHP, INR, BRL, NGN), protected by a plain-English **Fair Price Check** that compares live Solana DEX routing against global CoinGecko reference prices on both buys and sells.

Built for the **Superteam x CoinGecko Long Tail Hackathon** (Consumer Apps with CoinGecko Data track).

- **Live App:** https://slice-mauve-five.vercel.app
- **Demo Video (68s):** https://x.com/0xkakarotsh/status/2129836268175712386
- **Solana Actions Manifest:** https://slice-mauve-five.vercel.app/actions.json
- **Sample Solana Blink (Nvidia):** https://slice-mauve-five.vercel.app/api/actions/buy/NVDAx

## Screenshots

| Local-Currency Buy Ticket and Weekly Time Machine | Sell Ticket with Verified Mainnet Jupiter Route |
|---|---|
| ![Slice local-currency buy flow](docs/screenshots/01_trade_buy.png) | ![Slice sell flow with verified mainnet route](docs/screenshots/02_sell_verify.png) |

| Live Token-2022 Portfolio Holdings (1-Tap Buy and Sell) | Mobile View (390px) |
|---|---|
| ![Slice live Token-2022 portfolio](docs/screenshots/03_portfolio_holdings.png) | ![Slice mobile layout](docs/screenshots/04_mobile_view.png) |

## What Slice Does

1. **Real Mainnet Buy and Sell via Phantom or Solflare:** Pick from 8 verified Solana Token-2022 `xStocks` and Gold (`NVDAx`, `SPCXx`, `AAPLx`, `TSLAx`, `SPYx`, `QQQx`, `GOOGLx`, `GLDx`), pay or settle in USDC or SOL, and execute real Jupiter Swap v1 `VersionedTransaction (v0)` swaps directly from your wallet with live Solscan confirmation links.
2. **Fair Price Check (Buy Markup and Sell Exit Slippage):** Compares the live CoinGecko composite reference price, active Solana DEX pool depths, NYSE regular market hours (`America/New_York` with DST and weekend rollovers), and a live Jupiter Swap v1 quote. Returns one clear verdict (Fair, Caution, or Overpriced) and calculates a 1-click safe order size whenever a large trade triggers high pool impact.
3. **Graceful Zero-Balance Verification:** Anyone can inspect live quotes before connecting a wallet, or click **Verify route** to run a real Solana mainnet RPC simulation (`Slot`, route label, compute units, and estimated network fee) even with an unfunded wallet.
4. **My Portfolio (Live SPL and Token-2022 Holdings):** Reads your connected wallet's live tokenized stock and gold balances plus USDC and SOL cash in your chosen local currency, with 1-tap **Buy** and **Sell** actions on every position. Also supports inspecting any public Solana address without connecting a wallet.
5. **Solana Pay QR and Solana Blink:** Generates a scannable Solana Pay Transaction Request QR code and serves spec-compliant Solana Actions endpoints (`/actions.json` and `/api/actions/buy/[symbol]`) with full CORS headers.
6. **Weekly Savings Time Machine:** Simulates weekly local-currency saving over `3M`, `6M`, or `1Y` using real CoinGecko daily closing prices, reporting both gains and drawdowns honestly.

## CoinGecko API Endpoints Used

All CoinGecko calls run server-side through Next.js Route Handlers with in-memory TTL caching, in-flight request deduplication, stale-if-error fallback (`src/lib/cache.ts`, `src/lib/coingecko.ts`), and `Vercel-CDN-Cache-Control` edge caching (`s-maxage=30, stale-while-revalidate=60` on live assets, `s-maxage=300` on daily history). The API key never touches the client bundle.

- `GET /coins/markets?vs_currency=usd&ids=...`: Live USD prices, 24h price changes, 24h volumes, and official logos for all 8 assets.
- `GET /simple/price?ids=usd-coin,solana&vs_currencies=usd,php,eur,inr,brl,ngn,jpy,sgd`: Live multi-currency FX rates and SOL/USD pricing.
- `GET /onchain/search/pools?query={SYMBOL}&network=solana&include=base_token,quote_token,dex`: Active Solana DEX pools filtered strictly by verified SPL mint address to measure top pool depth and thin-pool markups.
- `GET /coins/{id}/market_chart?vs_currency=usd&days=365`: Real historical daily prices for the Weekly Savings Time Machine.

## Solana and Jupiter Architecture

- **Token-2022 Verified Mints (8 Decimals):** All 8 `xStocks` mints are verified on Solana mainnet under `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb` (`8` decimals). `/api/solana/balance` scans both legacy SPL Token (for USDC) and Token-2022 (for held `xStocks`) alongside native SOL balance.
- **Jupiter Swap v1 (Buy and Sell):** `/api/quote` and `/api/solana/swap-preview` fetch live mainnet routes for both `buy` and `sell` orders, build `v0` swap transactions with dynamic compute unit estimation, and `/api/solana/send` provides a clean server-proxied `sendRawTransaction` relay for wallets using `signTransaction`.
- **Solana Actions and Blinks:** `/actions.json` maps `/api/actions/buy/[symbol]` (`GET`, `OPTIONS`, `POST`) with `X-Action-Version: 2.2.1` and mainnet `X-Blockchain-Ids` headers.

## Local Setup

```powershell
# 1. Install dependencies
npm.cmd install

# 2. Configure environment
Copy-Item .env.example .env.local
# Add your CoinGecko Pro or Demo key to COINGECKO_API_KEY in .env.local

# 3. Run unit tests (Vitest)
npm.cmd test

# 4. Run ESLint and production build
npm.cmd run lint
npm.cmd run build

# 5. Start locally
npm.cmd run dev
```

## Project Structure

- `src/lib/assets.ts`: Verified 8-asset Token-2022 catalog and 8 local currencies.
- `src/lib/math/fairPrice.ts`: Pure NYSE market hours clock, pool impact, safe-split math, and Buy/Sell Fair Price verdict engine.
- `src/lib/math/dca.ts`: Pure weekly DCA Time Machine simulator.
- `src/lib/math/format.ts`: Locale-safe fiat, fractional share, and signed percentage formatters.
- `src/lib/coingecko.ts` and `src/lib/cache.ts`: Server-side CoinGecko Pro/Demo/Public client with TTL and dedup caching.
- `src/lib/jupiter.ts` and `src/lib/wallet.ts`: Jupiter Swap v1 Buy/Sell quote builder, `v0` transaction builder, and Phantom/Solflare signing helper.
- `src/components/PortfolioView.tsx`: Live local-currency Token-2022 holdings view with 1-tap Buy/Sell and public wallet inspector.
- `src/app/api/`: Route handlers for `/api/assets`, `/api/history`, `/api/quote`, `/api/solana/swap-preview`, `/api/solana/send`, `/api/solana/balance`, `/actions.json`, and `/api/actions/buy/[symbol]`.
- `tests/`: Vitest unit test suites (`slice-math.test.ts`, `blink-route.test.ts`) with 31 passing tests including static copy hygiene checks.

## Built During the Hackathon

Everything in this repository was built from scratch during the Superteam x CoinGecko Long Tail Hackathon (Dec 2026): pure TypeScript Buy/Sell fair-price, NYSE market-hours, and weekly DCA math modules with 31 Vitest unit tests; server-side CoinGecko Pro route handlers with Vercel Edge CDN caching and in-flight deduplication; real Phantom/Solflare Jupiter Swap v1 mainnet `v0` Buy/Sell execution with zero-balance route verification; live SPL and Token-2022 `My Portfolio` tracking; Solana Pay QR and Solana Actions/Blinks v2.2.1; and a plain-English `shadcn/ui` consumer interface.

## License

MIT. Built by `@0xkakarotsh` (`kakarot.sh`).
