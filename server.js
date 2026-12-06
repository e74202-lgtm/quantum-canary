// Quantum Canary, local version: watches Bitcoin nonstop and serves the
// site at http://localhost:4400. (Online, GitHub Actions runs scan-once.js
// instead and Vercel serves the page.)
const http = require("http");
const fs = require("fs");
const path = require("path");
const { load, save, catchUp } = require("./src/watch");
const { sleep } = require("./src/scan");

const PORT = Number(process.env.PORT || 4400);
const db = load();

async function loop() {
  for (;;) {
    try { await catchUp(db); }
    catch (err) { db.error = err.message; save(db); console.log("scan error:", err.message); }
    await sleep(60000); // a new block arrives about every 10 minutes; check once a minute
  }
}

const server = http.createServer((req, res) => {
  // Ignore anything after "?" (share links often add ?utm_source=... and must still work)
  const url = req.url.split("?")[0];
  if (url === "/data/moves.json") {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-cache" });
    return res.end(JSON.stringify(db));
  }
  if (url === "/" || url === "/index.html") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
    return res.end(fs.readFileSync(path.join(__dirname, "public", "index.html")));
  }
  res.writeHead(404); res.end("Not found");
});

server.listen(PORT, () => {
  console.log(`Quantum Canary running at http://localhost:${PORT}`);
  loop();
});
