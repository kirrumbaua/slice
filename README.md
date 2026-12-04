# Slice

Fair-price fractional US stocks and Gold on Solana, priced in your local currency.

Slice lets everyday users check how much of Nvidia, SpaceX, Apple, Tesla, S&P 500, Nasdaq 100, Google, or Gold they can buy across 8 global currencies (USD, EUR, SGD, JPY, PHP, INR, BRL, NGN), protected by a plain-English **Fair Price Check** that compares live Solana DEX routing against global CoinGecko reference prices before any order happens.

Built for the **Superteam x CoinGecko Long Tail Hackathon** (Consumer Apps with CoinGecko Data track).

- **Live App:** https://slice-mauve-five.vercel.app
- **Demo Video (52s):** https://x.com/0xkakarotsh/status/2128777554379366666
- **Solana Actions Manifest:** https://slice-mauve-five.vercel.app/actions.json
- **Sample Solana Blink (Nvidia):** https://slice-mauve-five.vercel.app/api/actions/buy/NVDAx

## Screenshots

| Local-Currency Hero & Asset Strip | Fair Price Shield & Thin-Pool Safe Split |
|---|---|
| ![Slice local-currency hero](docs/screenshots/01_hero_php.png) | ![Slice Fair Price Shield warning and proof drawer](docs/screenshots/02_fair_price_guard.png) |

| Weekly Savings Time Machine (364-Day CoinGecko History) | Mobile View (390px) |
|---|---|
| ![Slice Weekly Savings Time Machine](docs/screenshots/03_time_machine.png) | ![Slice mobile layout](docs/screenshots/04_mobile_view.png) |

## What Slice Does

1. **Multi-Currency Fractional Calculator:** Pick from 8 verified Solana Token-2022 `xStocks` and Gold (`NVDAx`, `SPCXx`, `AAPLx`, `TSLAx`, `SPYx`, `QQQx`, `GOOGLx`, `GLDx`), type any amount (such as `$50` or `€50`), and see exact fractional shares received with USDC or SOL.
2. **Fair Price Shield:** Compares the live CoinGecko composite reference price, active Solana DEX pool depths, NYSE regular market hours (`America/New_York` with DST and weekend rollovers), and a live Jupiter Swap v1 quote. Returns one clear verdict (Fair, Caution, or Overpriced), shows exact savings against thin pools and a typical `$25` international wire, and calculates a 1-click safe split size whenever a large order triggers high pool impact.
3. **Live Solana Mainnet Swap Preview:** Calls Jupiter Swap v1 (`lite-api.jup.ag/swap/v1/swap`) to build and dry-run simulate a real `VersionedTransaction (v0)` on Solana mainnet, surfacing the simulation slot, transaction bytes, compute budget, active DEX route labels, and estimated network fee in local currency.
4. **Solana Pay QR & Solana Blink:** Generates a scannable Solana Pay Transaction Request QR code and serves spec-compliant Solana Actions endpoints (`/actions.json` and `/api/actions/buy/[symbol]`) with full CORS headers.
5. **Weekly Savings Time Machine:** Simulates weekly local-currency saving over `3M`, `6M`, or `1Y` using real CoinGecko daily closing prices, reporting both gains and drawdowns honestly.

## CoinGecko API Endpoints Used

All CoinGecko calls run server-side through Next.js Route Handlers with an in-memory TTL, in-flight request deduplication, and stale-if-error fallback (`src/lib/cache.ts`, `src/lib/coingecko.ts`). The API key never touches the client bundle.

- `GET /coins/markets?vs_currency=usd&ids=...`: Live USD prices, 24h price changes, 24h volumes, and official logos for all 8 assets.
- `GET /simple/price?ids=usd-coin,solana&vs_currencies=usd,php,eur,inr,brl,ngn,jpy,sgd`: Live multi-currency FX rates and SOL/USD pricing.
- `GET /onchain/search/pools?query={SYMBOL}&network=solana&include=base_token,quote_token,dex`: Active Solana DEX pools filtered strictly by verified SPL mint address to measure top pool depth and thin-pool markups.
- `GET /coins/{id}/market_chart?vs_currency=usd&days=365`: Real historical daily prices for the Weekly Savings Time Machine.

## Solana & Jupiter Architecture

- **Token-2022 Verified Mints (8 Decimals):** All 8 `xStocks` mints are verified on Solana mainnet under `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb` (`8` decimals). `/api/solana/balance` queries both legacy SPL Token (for USDC) and Token-2022 (for held `xStocks`) alongside native SOL balance.
- **Jupiter Swap v1:** `/api/quote` and `/api/solana/swap-preview` fetch live mainnet routes and build `v0` swap transactions with dynamic compute unit estimation.
- **Solana Actions / Blinks:** `/actions.json` maps `/api/actions/buy/[symbol]` (`GET`, `OPTIONS`, `POST`) with `X-Action-Version: 2.2.1` and mainnet `X-Blockchain-Ids` headers.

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
- `src/lib/math/fairPrice.ts`: Pure NYSE market hours clock, pool impact, safe-split math, and Fair Price verdict engine.
- `src/lib/math/dca.ts`: Pure weekly DCA Time Machine simulator.
- `src/lib/math/format.ts`: Locale-safe fiat, fractional share, and signed percentage formatters.
- `src/lib/coingecko.ts` & `src/lib/cache.ts`: Server-side CoinGecko Pro/Demo/Public client with TTL + dedup caching.
- `src/lib/jupiter.ts`: Jupiter Swap v1 quote and `v0` transaction preview builder.
- `src/app/api/`: Route handlers for `/api/assets`, `/api/history`, `/api/quote`, `/api/solana/swap-preview`, `/api/solana/balance`, `/actions.json`, and `/api/actions/buy/[symbol]`.
- `tests/`: Vitest unit test suites (`slice-math.test.ts`, `blink-route.test.ts`).

## Built During the Hackathon

Everything in this repository was built from scratch during the Superteam x CoinGecko Long Tail Hackathon (Dec 2026): pure TypeScript fair-price, NYSE market-hours, and weekly DCA math modules with 27 Vitest unit tests; server-side CoinGecko Pro route handlers with TTL and in-flight deduplication; Jupiter Swap v1 mainnet `v0` transaction simulation; Token-2022 wallet balance queries; Solana Pay QR and Solana Actions/Blinks v2.2.1; and a plain-English `shadcn/ui` consumer interface.

## License

MIT. Built by `@0xkakarotsh` (`kakarot.sh`).
