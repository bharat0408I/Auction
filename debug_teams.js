const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('server/database/auction.db');

db.serialize(() => {
    console.log("--- TEAMS ---");
    db.all("SELECT id, name, total_purse, remaining_purse FROM teams", (err, rows) => {
        if (err) console.error(err);
        else console.log(rows);
    });

    console.log("--- PLAYERS (SOLD) ---");
    db.all("SELECT id, name, status, sold_to, sold_price FROM players WHERE status = 'SOLD'", (err, rows) => {
        if (err) console.error(err);
        else console.log(rows);
    });
});
