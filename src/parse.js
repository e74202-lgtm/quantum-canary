// Reads a raw Bitcoin block (the bytes, exactly as miners store it) and lists
// every transaction with its inputs. No libraries: just walks the bytes.
const crypto = require("crypto");

function sha256d(buf) {
  const once = crypto.createHash("sha256").update(buf).digest();
  return crypto.createHash("sha256").update(once).digest();
}

function parseBlock(buf) {
  let pos = 80; // skip the 80-byte block header

  function varint() {
    const first = buf[pos++];
    if (first < 0xfd) return first;
    if (first === 0xfd) { const v = buf.readUInt16LE(pos); pos += 2; return v; }
    if (first === 0xfe) { const v = buf.readUInt32LE(pos); pos += 4; return v; }
    const v = Number(buf.readBigUInt64LE(pos)); pos += 8; return v;
  }

  const txCount = varint();
  const txs = [];

  for (let t = 0; t < txCount; t++) {
    const start = pos;
    pos += 4; // version
    let segwit = false;
    if (buf[pos] === 0x00 && buf[pos + 1] === 0x01) { segwit = true; pos += 2; }
    const bodyStart = pos; // inputs + outputs start here

    const inputs = [];
    const nIn = varint();
    for (let i = 0; i < nIn; i++) {
      const prevTxid = Buffer.from(buf.subarray(pos, pos + 32)).reverse().toString("hex");
      pos += 32;
      const vout = buf.readUInt32LE(pos); pos += 4;
      const scriptLen = varint();
      const scriptSig = buf.subarray(pos, pos + scriptLen);
      pos += scriptLen;
      pos += 4; // sequence
      inputs.push({ prevTxid, vout, scriptSig, witnessItems: 0 });
    }
    const nOut = varint();
    for (let o = 0; o < nOut; o++) {
      pos += 8; // value
      const len = varint();
      pos += len;
    }
    const bodyEnd = pos;

    if (segwit) {
      for (let i = 0; i < nIn; i++) {
        const items = varint();
        inputs[i].witnessItems = items;
        for (let w = 0; w < items; w++) { const len = varint(); pos += len; }
      }
    }
    const lockStart = pos;
    pos += 4; // locktime

    // The txid ignores the segwit parts: version + body + locktime.
    const legacy = Buffer.concat([
      buf.subarray(start, start + 4),
      buf.subarray(bodyStart, bodyEnd),
      buf.subarray(lockStart, lockStart + 4),
    ]);
    const txid = Buffer.from(sha256d(legacy)).reverse().toString("hex");
    txs.push({ txid, inputs });
  }
  return txs;
}

// A P2PK coin is unlocked with only a signature (no public key, because the
// key is already written on the chain). So its unlock script is exactly one
// pushed DER signature, which starts with 0x30. We double-check every match
// with the API afterwards, so a rare false match costs nothing.
function looksLikeP2PKSpend(input) {
  const s = input.scriptSig;
  if (input.witnessItems > 0) return false;
  if (s.length < 10 || s.length > 74) return false;
  const pushLen = s[0];
  return pushLen >= 9 && pushLen <= 73 && s.length === pushLen + 1 && s[1] === 0x30;
}

function isCoinbase(input) {
  return /^0+$/.test(input.prevTxid);
}

module.exports = { parseBlock, looksLikeP2PKSpend, isCoinbase };
