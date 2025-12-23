const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('database/auction.db');

db.serialize(() => {
    console.log("--- USERS ---");
    db.each("SELECT * FROM users", (err, row) => {
        console.log(row);
    });

    console.log("--- TEAMS ---");
    db.each("SELECT * FROM teams", (err, row) => {
        console.log(row);
    });
});

setTimeout(() => {
    db.close();
}, 2000);
