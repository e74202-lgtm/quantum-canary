// Runs the watcher one time and exits. GitHub Actions runs this every
// few minutes, then commits data/moves.json so the website can read it.
const { load, save, catchUp } = require("./src/watch");

(async () => {
  const db = load();
  const maxBlocks = Number(process.env.MAX_BLOCKS || 400); // keeps one run well under the time limit
  try {
    const n = await catchUp(db, { maxBlocks });
    console.log(`Scanned ${n} block(s). Up to block ${db.scannedTo} of ${db.tip}. ${db.moves.length} moves saved.`);
  } catch (err) {
    // Save the error so the website can say "data source isn't answering".
    db.error = err.message;
    save(db);
    console.log("Scan failed:", err.message);
  }
})();
