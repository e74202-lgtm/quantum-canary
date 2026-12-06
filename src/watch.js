// The watcher: loads saved moves, scans every new block since last time,
// sends alerts for live moves, and saves data/moves.json.
// Used by server.js (local, runs forever) and scan-once.js (GitHub Actions).
const fs = require("fs");
const path = require("path");
const { scanBlock, addWallets, tipHeight } = require("./scan");
const { sendAlert, alertsUrl, contract } = require("./alerts");

const START_HEIGHT = Number(process.env.START_HEIGHT || 978541); // first block of Dec 3, 2026 (UTC)
const DATA = path.join(__dirname, "..", "data");
const FILE = path.join(DATA, "moves.json");

const settings = () => ({ alertsUrl: alertsUrl(), ...contract() });

function load() {
  try { return JSON.parse(fs.readFileSync(FILE, "utf8")); }
  catch { return { startHeight: START_HEIGHT, scannedTo: START_HEIGHT - 1, moves: [] }; }
}

function save(db) {
  fs.mkdirSync(DATA, { recursive: true });
  db.updatedAt = Math.floor(Date.now() / 1000);
  Object.assign(db, settings()); // alert link and contract address, from repo settings
  fs.writeFileSync(FILE + ".tmp", JSON.stringify(db, null, 1));
  fs.renameSync(FILE + ".tmp", FILE); // write-then-rename, so a crash never leaves half a file
}

// Scans up to maxBlocks new blocks. Returns how many it scanned.
async function catchUp(db, { maxBlocks = Infinity, onStatus = () => {} } = {}) {
  // One-time fix-up: older saved moves have no wallet addresses yet.
  for (const m of db.moves) {
    if (m.wallets) continue;
    onStatus("adding wallet addresses");
    m.wallets = await addWallets(m);
    save(db);
  }

  // Settings changed (e.g. contract address added)? Save even if no new block came in.
  const now = settings();
  if (Object.keys(now).some((k) => (db[k] || null) !== now[k])) save(db);

  db.tip = await tipHeight();
  let scanned = 0;
  while (db.scannedTo < db.tip && scanned < maxBlocks) {
    const h = db.scannedTo + 1;
    const backfilling = db.tip - h > 3;
    onStatus(backfilling ? `catching up: block ${h} of ${db.tip}` : "live");
    // While catching up, fetch 3 blocks at once (the API is slow per block),
    // then save them in order so nothing is skipped.
    const count = backfilling ? Math.min(3, db.tip - h + 1, maxBlocks - scanned) : 1;
    const heights = Array.from({ length: count }, (_, i) => h + i);
    const results = await Promise.all(heights.map((x) => scanBlock(x)));
    for (const result of results) {
      db.moves.push(...result.moves);
      db.scannedTo = result.height;
      scanned++;
      for (const m of result.moves) {
        console.log(`[${result.height}] ${m.btc} BTC moved (oldest coin from block ${m.oldestHeight})`);
        // Only alert on live moves, not on the history we're catching up on.
        if (!backfilling) await sendAlert(m).catch((e) => console.log("alert failed:", e.message));
      }
    }
    db.error = null;
    save(db);
  }
  onStatus(db.scannedTo >= db.tip ? "live" : `catching up: block ${db.scannedTo} of ${db.tip}`);
  return scanned;
}

module.exports = { load, save, catchUp, FILE };
