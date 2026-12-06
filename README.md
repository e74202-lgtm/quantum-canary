# Quantum Canary

A live tracker of Bitcoin's oldest exposed-key coins. When a coin from 2009–2013 that has its public key written on-chain (the "P2PK" type) moves, the canary chirps.

Live site: https://quantum-canary-five.vercel.app

## How it runs online

1. **GitHub Actions** (`.github/workflows/scan.yml`) runs `scan-once.js` every ~5 minutes. It reads new Bitcoin blocks from the free mempool.space API, sends Telegram alerts for live moves, and commits `data/moves.json`.
2. **Vercel** serves `public/` and proxies `/data/moves.json` to that file on GitHub (see `vercel.json`). Data-only commits don't trigger a rebuild.

## Run it on your computer

```bash
npm start
```

Then open http://localhost:4400. The local server scans nonstop and serves the same page.

## How the scan works

1. `src/parse.js` reads each block's raw bytes and flags inputs that look like a P2PK spend: an unlock script holding only a signature.
2. `src/scan.js` double-checks each flagged transaction with the API. Coins created after block 250,000 (Aug 2013) are skipped, since they aren't old sleeping coins.
3. `src/address.js` turns each exposed public key into the normal `1…` address explorers show.
4. `src/watch.js` saves progress, so every run picks up where the last one stopped.

## Alerts

- **On the site:** "Get alerts" turns on browser notifications while the page is open.
- **Telegram (optional):** add `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` as repo secrets, and `ALERTS_URL` (your channel link) as a repo variable. "Get alerts" then opens the channel instead. Locally, put the same names in `.env` (see `.env.example`).

## Contract address (at coin launch)

Set two repo variables and the address shows on the first screen within ~5 minutes, with a copy button. No code change needed:

```bash
gh variable set CONTRACT_ADDRESS -R e74202-lgtm/quantum-canary --body "YOUR_CONTRACT_ADDRESS"
gh variable set CONTRACT_LINK -R e74202-lgtm/quantum-canary --body "https://link-to-its-chart"
```

Delete them (`gh variable delete CONTRACT_ADDRESS -R e74202-lgtm/quantum-canary`) to hide it again.

## Settings (environment variables)

- `PORT`: local port, default 4400
- `START_HEIGHT`: first block to scan (default 978541, the start of Dec 3, 2026)
- `OLD_BEFORE_HEIGHT`: what counts as "old" (default 250000)
- `MAX_BLOCKS`: most blocks one Actions run scans (default 400)
