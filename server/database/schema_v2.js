const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'auction.db');
const db = new sqlite3.Database(dbPath);

console.log('Upgrading Schema to V2...');

db.serialize(() => {
    // 1. Add logo_url to teams
    db.run("ALTER TABLE teams ADD COLUMN logo_url TEXT", (err) => {
        if (err && !err.message.includes('duplicate column')) console.error("Team col error:", err.message);
        else console.log("Added logo_url to teams.");
    });

    // 2. Add image_url to players
    db.run("ALTER TABLE players ADD COLUMN image_url TEXT", (err) => {
        if (err && !err.message.includes('duplicate column')) console.error("Player img error:", err.message);
        else console.log("Added image_url to players.");
    });

    // 3. Add stats to players
    db.run("ALTER TABLE players ADD COLUMN stats TEXT", (err) => {
        if (err && !err.message.includes('duplicate column')) console.error("Player stats error:", err.message);
        else console.log("Added stats to players.");
    });
});

db.close(() => console.log("Schema V2 Upgrade Complete."));
