// Scans Bitcoin blocks for exposed-key (P2PK) coins being moved.
// Data comes from the free public mempool.space API (no key needed).
const { parseBlock, looksLikeP2PKSpend, isCoinbase } = require("./parse");
const { addressFromP2PKScript } = require("./address");

const API = process.env.MEMPOOL_API || "https://mempool.space/api";
// Only count "old" coins: created before this block (250,000 = Aug 2013).
// Someone can still make brand-new coins of the old exposed-key type today;
// those aren't sleeping early coins, so we skip them.
const OLD_BEFORE_HEIGHT = Number(process.env.OLD_BEFORE_HEIGHT || 250000);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(path, as = "json") {
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      const res = await fetch(API + path, { signal: AbortSignal.timeout(60000) });
      if (res.status === 429) { await sleep(5000 * attempt); continue; } // rate limited: wait and retry
      if (!res.ok) throw new Error(`${res.status} for ${path}`);
      if (as === "json") return await res.json();
      if (as === "text") return (await res.text()).trim();
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      if (attempt === 5) throw err;
      await sleep(2000 * attempt);
    }
  }
}

const tipHeight = async () => Number(await get("/blocks/tip/height", "text"));
const blockHash = (height) => get(`/block-height/${height}`, "text");

// Where a coin was first created: the block of the transaction that made it.
const originCache = new Map();
async function origin(txid) {
  if (originCache.has(txid)) return originCache.get(txid);
  const tx = await get(`/tx/${txid}`);
  const info = {
    height: tx.status.block_height,
    time: tx.status.block_time,
    miningReward: tx.vin.some((v) => v.is_coinbase),
  };
  originCache.set(txid, info);
  return info;
}

// Returns one "move" for every transaction in the block that spends P2PK coins.
// Fills in wallet addresses for moves saved before addresses were recorded.
async function addWallets(move) {
  const tx = await get(`/tx/${move.txid}`);
  const wallets = [];
  for (const v of tx.vin) {
    if (!v.prevout || v.prevout.scriptpubkey_type !== "p2pk") continue;
    const o = await origin(v.txid);
    if (o.height >= OLD_BEFORE_HEIGHT) continue;
    wallets.push({
      address: addressFromP2PKScript(v.prevout.scriptpubkey),
      btc: v.prevout.value / 1e8,
      minedHeight: o.height,
      minedTime: o.time,
      miningReward: o.miningReward,
    });
  }
  return wallets;
}

async function scanBlock(height) {
  const hash = await blockHash(height);
  const raw = await get(`/block/${hash}/raw`, "buffer");
  const txs = parseBlock(raw);

  const candidates = txs.filter((t) => t.inputs.some((i) => !isCoinbase(i) && looksLikeP2PKSpend(i)));
  const moves = [];

  for (const cand of candidates) {
    const tx = await get(`/tx/${cand.txid}`); // confirm with full details
    const p2pk = tx.vin.filter((v) => v.prevout && v.prevout.scriptpubkey_type === "p2pk");

    const exposed = [];
    const wallets = [];
    let oldest = null;
    let rewards = 0;
    for (const v of p2pk) {
      const o = await origin(v.txid);
      if (o.height >= OLD_BEFORE_HEIGHT) continue; // a new coin, not a sleeping one
      exposed.push(v);
      wallets.push({
        address: addressFromP2PKScript(v.prevout.scriptpubkey),
        btc: v.prevout.value / 1e8,
        minedHeight: o.height,
        minedTime: o.time,
        miningReward: o.miningReward,
      });
      if (o.miningReward) rewards++;
      if (!oldest || o.height < oldest.height) oldest = o;
    }
    if (!exposed.length) continue; // false match or only new coins

    const sats = exposed.reduce((sum, v) => sum + v.prevout.value, 0);
    moves.push({
      txid: tx.txid,
      blockHeight: height,
      blockTime: tx.status.block_time,
      btc: sats / 1e8,
      coins: exposed.length,
      miningRewards: rewards,
      oldestHeight: oldest.height,
      oldestTime: oldest.time,
      // Where the coins went, e.g. "v0_p2wsh" usually means a multisig vault.
      sentTo: [...new Set(tx.vout.map((o) => o.scriptpubkey_type))],
      wallets,
    });
  }
  return { height, hash, txCount: txs.length, moves };
}

module.exports = { scanBlock, addWallets, tipHeight, sleep };
