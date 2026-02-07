const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.resolve(__dirname, 'auction.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
    console.log("Adding sold_at column to players table...");

    // Add sold_at column
    db.run("ALTER TABLE players ADD COLUMN sold_at DATETIME", (err) => {
        if (err && err.message.includes('duplicate column')) {
            console.log("Column sold_at already exists.");
        } else if (err) {
            console.error("Error adding column:", err.message);
        } else {
            console.log("Column sold_at added successfully.");
        }
    });
});

db.close();
