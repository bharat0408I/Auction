const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'auction.db');
const db = new sqlite3.Database(dbPath);

console.log('Updating Schema at:', dbPath);

db.serialize(() => {
    // 1. Create Bids Table (History)
    db.run(`CREATE TABLE IF NOT EXISTS bids (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        player_id INTEGER NOT NULL,
        team_id INTEGER NOT NULL,
        amount REAL NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(player_id) REFERENCES players(id),
        FOREIGN KEY(team_id) REFERENCES teams(id)
    )`, (err) => {
        if (err) console.error("Error creating bids table:", err);
        else console.log("Bids table ready.");
    });

    // 2. Create Auction State Table (Singleton)
    db.run(`CREATE TABLE IF NOT EXISTS auction_state (
        id INTEGER PRIMARY KEY CHECK (id = 1), -- Ensure only one row
        current_player_id INTEGER,
        current_bid_amount REAL DEFAULT 0,
        current_winning_team_id INTEGER,
        status TEXT DEFAULT 'WAITING', -- WAITING, ACTIVE, SOLD, UNSOLD
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(current_player_id) REFERENCES players(id),
        FOREIGN KEY(current_winning_team_id) REFERENCES teams(id)
    )`, (err) => {
        if (err) console.error("Error creating auction_state table:", err);
        else console.log("Auction State table ready.");
    });

    // 3. Initialize Singleton Row
    db.run(`INSERT OR IGNORE INTO auction_state (id, status) VALUES (1, 'WAITING')`, (err) => {
        if (!err) console.log("Auction State initialized.");
    });
});

db.close(() => console.log("Schema update complete."));
