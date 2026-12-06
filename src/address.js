// Turns an exposed public key into the normal "1..." Bitcoin address that
// explorers show for it. (Old P2PK coins store only the key, not an address.)
const crypto = require("crypto");

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function base58(buf) {
  let n = BigInt("0x" + (buf.toString("hex") || "0"));
  let out = "";
  while (n > 0n) { out = ALPHABET[Number(n % 58n)] + out; n /= 58n; }
  for (const byte of buf) { if (byte !== 0) break; out = "1" + out; }
  return out;
}

const sha = (b) => crypto.createHash("sha256").update(b).digest();

function addressFromPubkey(pubkeyHex) {
  const hash160 = crypto.createHash("ripemd160").update(sha(Buffer.from(pubkeyHex, "hex"))).digest();
  const payload = Buffer.concat([Buffer.from([0x00]), hash160]);
  const checksum = sha(sha(payload)).subarray(0, 4);
  return base58(Buffer.concat([payload, checksum]));
}

// A P2PK script is: <push length> <public key> OP_CHECKSIG (0xac)
function addressFromP2PKScript(scriptHex) {
  const len = parseInt(scriptHex.slice(0, 2), 16);
  return addressFromPubkey(scriptHex.slice(2, 2 + len * 2));
}

module.exports = { addressFromP2PKScript };
