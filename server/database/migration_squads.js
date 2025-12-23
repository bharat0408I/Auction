const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('server/database/auction.db');

db.serialize(() => {
    // Add sold_to and sold_price columns if they don't exist
    // SQLite doesn't support IF NOT EXISTS in ALTER TABLE, so we try and ignore error

    db.run("ALTER TABLE players ADD COLUMN sold_to INTEGER", (err) => {
        if (!err) console.log("Added sold_to column");
        else console.log("sold_to column might already exist or error:", err.message);
    });

    db.run("ALTER TABLE players ADD COLUMN sold_price REAL DEFAULT 0", (err) => {
        if (!err) console.log("Added sold_price column");
        else console.log("sold_price column might already exist or error:", err.message);
    });
});
