# Quantum Canary 🐤

A live tracker of Bitcoin's oldest exposed-key coins. When a coin from 2009–2013 that has its public key written on-chain (the "P2PK" type) moves, the canary chirps.

## Run it

```bash
npm start
```

Then open http://localhost:4400

On the first run it catches up on every block since Dec 3, 2026 (about 30 minutes). Progress is saved in `data/moves.json`, so a restart picks up where it left off.

## How it works

1. `src/scan.js` downloads each new Bitcoin block from the free mempool.space API.
2. `src/parse.js` reads the block's raw bytes and flags inputs that look like a P2PK spend: an unlock script holding only a signature.
3. Each flagged transaction is double-checked with the API. Coins created after block 250,000 (Aug 2013) are skipped, since they aren't old sleeping coins.
4. `server.js` saves every move and serves the dashboard (`public/index.html`).

## Telegram alerts (optional)

Copy `.env.example` to `.env` and fill in `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`. Only live moves get alerts, not the history it catches up on.

## Settings (environment variables)

- `PORT`: default 4400
- `START_HEIGHT`: first block to scan (default 978541, the start of Dec 3, 2026)
- `OLD_BEFORE_HEIGHT`: what counts as "old" (default 250000)
