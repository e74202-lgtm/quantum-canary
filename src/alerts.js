// Optional Telegram alerts. Turn them on by adding two lines to .env:
//   TELEGRAM_BOT_TOKEN=...   (from @BotFather)
//   TELEGRAM_CHAT_ID=...     (your channel or chat, e.g. @quantumcanary)
//   ALERTS_URL=https://t.me/yourchannel   (the "Get alerts" button opens this)
// Leave them out and the canary still runs; it just doesn't post.
// Online (GitHub Actions) the same names come from the repo's secrets instead.
const fs = require("fs");
const path = require("path");

const NAMES = ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID", "ALERTS_URL", "CONTRACT_ADDRESS", "CONTRACT_LINK"];

function env() {
  const fromSystem = Object.fromEntries(NAMES.filter((n) => process.env[n]).map((n) => [n, process.env[n]]));
  try {
    const text = fs.readFileSync(path.join(__dirname, "..", ".env"), "utf8");
    const fromFile = Object.fromEntries(
      text.split("\n").filter((l) => l.includes("=") && !l.startsWith("#"))
        .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()])
    );
    return { ...fromFile, ...fromSystem };
  } catch { return fromSystem; }
}

// The coin's contract address and the page it links to (e.g. its chart),
// set as repo variables CONTRACT_ADDRESS and CONTRACT_LINK. Blank = hidden.
function contract() {
  const e = env();
  const address = (e.CONTRACT_ADDRESS || "").trim();
  const valid = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address) || /^0x[0-9a-fA-F]{40}$/.test(address);
  const link = (e.CONTRACT_LINK || "").trim();
  return { contract: valid ? address : null, contractLink: valid && /^https:\/\//.test(link) ? link : null };
}

function alertsUrl() {
  const url = env().ALERTS_URL || "";
  return /^https:\/\//.test(url) ? url : null;
}

const year = (t) => new Date(t * 1000).getUTCFullYear();

async function sendAlert(m) {
  const e = env();
  if (!e.TELEGRAM_BOT_TOKEN || !e.TELEGRAM_CHAT_ID) return;
  const where = m.sentTo.includes("v0_p2wsh") ? "Sent to a multisig-style vault (looks like a security upgrade)." : `Sent to: ${m.sentTo.join(", ")}`;
  const text =
    `🐤 <b>Canary chirp: ${m.btc.toLocaleString()} BTC from ${year(m.oldestTime)} just moved</b>\n` +
    `${m.coins} exposed-key coin${m.coins > 1 ? "s" : ""}${m.miningRewards ? ` (${m.miningRewards} early mining reward${m.miningRewards > 1 ? "s" : ""})` : ""}, block ${m.blockHeight}.\n` +
    `${where}\n` +
    `A move is not proof of a hack.\n` +
    `<a href="https://mempool.space/tx/${m.txid}">View transaction</a>`;
  const res = await fetch(`https://api.telegram.org/bot${e.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: e.TELEGRAM_CHAT_ID, text, parse_mode: "HTML", disable_web_page_preview: true }),
  });
  if (!res.ok) throw new Error(`Telegram said ${res.status}`);
}

module.exports = { sendAlert, alertsUrl, contract };
