// Quantum Canary, local version: watches Bitcoin nonstop and serves the
// site at http://localhost:4400. (Online, GitHub Actions runs scan-once.js
// instead and Vercel serves the page.)
const http = require("http");
const fs = require("fs");
const path = require("path");
const { load, save, catchUp } = require("./src/watch");
const { sleep } = require("./src/scan");

const PORT = Number(process.env.PORT || 4400);
const PUBLIC = path.join(__dirname, "public");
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
  // Static files from public/ (same as Vercel serves online)
  const TYPES = { ".html": "text/html; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };
  const name = url === "/" ? "index.html" : path.normalize(url).replace(/^[/\\]+/, "");
  const file = path.join(PUBLIC, name);
  if (file.startsWith(PUBLIC + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
    return res.end(fs.readFileSync(file));
  }
  res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
  res.end(fs.readFileSync(path.join(PUBLIC, "404.html")));
});

server.listen(PORT, () => {
  console.log(`Quantum Canary running at http://localhost:${PORT}`);
  loop();
});
