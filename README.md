# Slice

Compare competing Solana issuers for fractional US stocks, US Treasuries, Gold, and any Solana coin in your local currency, with automatic Fair Price protection and an instant risk-free practice account.

Built for the **Superteam x CoinGecko Long Tail Hackathon** (Consumer Apps with CoinGecko Data track).

- **Live App:** https://slice-mauve-five.vercel.app
- **Demo Video:** https://x.com/0xkakarotsh/status/2129926734061711569
- **Solana Actions Manifest:** https://slice-mauve-five.vercel.app/actions.json
- **Sample Solana Blink (Nvidia):** https://slice-mauve-five.vercel.app/api/actions/buy/NVDAx

## Screenshots

| Multi-Issuer Nvidia Price Match & Instant Practice Buy | 6-Issuer Solana Gold Comparison (Paxos vs. Tether vs. MKS PAMP) |
|---|---|
| ![Slice local-currency buy flow with multi-issuer match](docs/screenshots/01_trade_buy.png) | ![Slice 6-issuer gold comparison on Solana](docs/screenshots/03_gold_multi_issuer.png) |

| Instant Practice Portfolio & Plain-English Money Summary | Mobile Layout (390px) with Live Issuer Comparison |
|---|---|
| ![Slice practice portfolio and money summary](docs/screenshots/02_practice_portfolio.png) | ![Slice mobile layout at 390px](docs/screenshots/04_mobile_view.png) |

## What Slice Does

1. **Multi-Issuer Fair Price Router:** People want Nvidia, Apple, Tesla, SpaceX, S&P 500, Nasdaq 100, or Gold without decoding competing tickers (`NVDAx` vs `NVDAon` vs `NVDA`, or `PAXG` vs `XAUt0` vs `XAUM` vs `DGLD`). Slice queries all competing Solana issuers for an asset live via CoinGecko, filters out thin-pool traps and unit-size mismatches, automatically routes to the cheapest liquid issuer, and displays the exact savings in your local currency (`USD`, `EUR`, `SGD`, `JPY`, `PHP`, `INR`, `BRL`, `NGN`).
2. **Instant $1,000 Practice Account:** First-time users can buy and sell fractional stocks, US Treasuries, Gold, and crypto at live CoinGecko and Solana prices in one tap with zero wallet setup. One toggle switches between **Practice** and **Real Wallet** whenever you are ready.
3. **Universal Solana Coin Search & Plain-English Safety Check:** Search curated categories (`Stocks`, `Treasuries & ETFs`, `Gold`, `Crypto`) or look up any Solana coin by name or mint address. Non-RWA coins automatically display a four-point plain-English safety summary covering market depth, supply/freeze controls, holder spread, and recent buy/sell activity.
4. **Unified My Money View & Pay With Any Coin:** Connect Phantom or Solflare (or inspect any public Solana address) to view tokenized stocks, US Treasuries, and Gold right alongside the crypto you already hold, topped with a one-sentence plain-English money summary. Funded wallets can pay with Digital Dollar (`USDC`), Solana (`SOL`), or any liquid coin already held in the wallet.
5. **Gift / Share a Slice & Weekly Savings Simulator:** Generate a scannable Solana Pay QR code and shareable Solana Actions link for any amount, and simulate weekly local-currency saving over `3M`, `6M`, or `1Y` using real CoinGecko historical prices.

## How CoinGecko API is used

All CoinGecko calls run server-side through Next.js Route Handlers (`src/lib/coingecko.ts`, `src/lib/cache.ts`) with in-memory TTL caching, in-flight deduplication, stale-if-error fallback, and `Vercel-CDN-Cache-Control` edge caching. The API key never reaches the client bundle. Market, RWA issuer, and onchain data are attributed to [CoinGecko API](https://www.coingecko.com/en/api).

- `GET /rwas/{id}?tokens=true&tokenized_market_data=true`: Discovers every competing Solana issuer for each real-world asset (`nvidia`, `apple`, `tesla`, `spacex`, `spdr-s-p-500-etf-trust`, `invesco-qqq-etf`, `alphabet-class-a`, `gold`) alongside CoinGecko's global reference price.
- `GET /onchain/networks/solana/tokens/multi/{addresses}`: Fetches live prices, pool reserve depth, decimals, and 24h volume across all competing Solana issuers in a single batched call so Slice can pick the cheapest deep issuer and skip thin pools.
- `GET /coins/markets` & `GET /simple/price`: Live prices, logos, 24h performance, and real-time conversion across 8 local currencies (`USD`, `EUR`, `SGD`, `JPY`, `PHP`, `INR`, `BRL`, `NGN`).
- `GET /onchain/search/pools` & `GET /onchain/networks/solana/tokens/{address}`: Universal live search across Solana tokens by name, symbol, or contract address.
- `GET /onchain/networks/solana/tokens/{address}/info`, `/pools`, and `/trades`: Powers the plain-English four-point safety check (liquidity depth, mint/freeze controls, top-10 holder spread, and recent buyer/seller balance).
- `GET /onchain/wallets/{address}/balances?networks=solana` & `GET /onchain/wallets/{address}/pnl?networks=solana`: Unifies real-world assets and existing crypto holdings with realized/unrealized PnL for the **My Money** summary.
- `GET /coins/{id}/market_chart?vs_currency=usd&days=365` & `GET /onchain/networks/solana/tokens/{address}/ohlcv/day`: Real historical daily prices for both curated assets and searched Solana coins.

## How Solana is used

- **Mainnet Execution via Jupiter Swap v1:** `/api/quote` and `/api/solana/swap-preview` route Buy and Sell orders through the auto-selected winning Solana issuer mint (or any searched Solana token), support paying with `USDC`, `SOL`, or any liquid SPL token held in the wallet, build `VersionedTransaction (v0)` swaps with dynamic compute limits, and relay signed transactions via `/api/solana/send`.
- **SPL & Token-2022 Wallet Balances:** `/api/solana/balance` combines real-time Solana mainnet RPC reads (`Tokenkeg...` and `TokenzQd...` plus native `SOL`) with CoinGecko wallet valuation and PnL.
- **Solana Actions & Blinks (v2.2.1):** `/actions.json` and `/api/actions/buy/[symbol]` (`GET`, `OPTIONS`, `POST`) serve spec-compliant Solana Pay QR codes and shareable Blink transaction requests with full CORS and blockchain headers.

## Local Setup

```powershell
# 1. Install dependencies
npm.cmd install

# 2. Configure environment
Copy-Item .env.example .env.local
# Set COINGECKO_API_KEY in .env.local (never commit real keys)

# 3. Run unit tests (Vitest)
npm.cmd test

# 4. Run ESLint and production build
npm.cmd run lint
npm.cmd run build

# 5. Start locally
npm.cmd run dev
```

## Project Structure

- `src/lib/assets.ts`: Curated 4-category catalog (`Stocks`, `Treasuries & ETFs`, `Gold`, `Crypto`), multi-issuer RWA IDs, and 8 local currencies.
- `src/lib/math/issuerRouter.ts`: Pure multi-issuer best-price router that filters thin pools and unit mismatches while computing exact per-unit and order savings.
- `src/lib/math/tokenSafety.ts`: Plain-English four-point Solana token safety and liquidity evaluator.
- `src/lib/math/practice.ts` & `src/lib/math/walletDigest.ts`: Instant `$1,000` practice portfolio reducer, multi-dot numeric input sanitizer, and plain-English wallet summary engine.
- `src/lib/math/fairPrice.ts` & `src/lib/math/dca.ts`: Fair-price spread check, Wall Street hours clock, safe-split sizing, and weekly DCA simulator.
- `src/lib/coingecko.ts`, `src/lib/jupiter.ts`, `src/lib/wallet.ts`: Server-side CoinGecko client, Jupiter Swap v1 multi-token router, and Phantom/Solflare wallet helper.
- `src/app/api/`: Route handlers for `/api/assets`, `/api/quote`, `/api/search`, `/api/token-check`, `/api/history`, `/api/solana/balance`, `/api/solana/swap-preview`, `/api/solana/send`, `/actions.json`, and `/api/actions/buy/[symbol]`.
- `tests/`: Vitest suites covering multi-issuer routing, token safety, practice portfolio, wallet digest, fair-price math, Blinks, and UI copy hygiene.

## License

MIT. Built by `@0xkakarotsh` (`kakarot.sh`).
