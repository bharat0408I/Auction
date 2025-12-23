const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'auction.db');
const db = new sqlite3.Database(dbPath);

console.log('Seeding Players at:', dbPath);

const players = [
    { name: "Virat Kohli", category: "Batsman", base_price: 2.0, stats: "Matches: 237, Runs: 7263, Avg: 37.25, SR: 130.02" },
    { name: "Rohit Sharma", category: "Batsman", base_price: 2.0, stats: "Matches: 243, Runs: 6211, Avg: 29.58, SR: 130.05" },
    { name: "Jasprit Bumrah", category: "Bowler", base_price: 2.0, stats: "Matches: 120, Wickets: 145, Econ: 7.4, Best: 5/10" },
    { name: "Hardik Pandya", category: "All-Rounder", base_price: 1.5, stats: "Matches: 123, Runs: 2309, Wickets: 53, SR: 145" },
    { name: "MS Dhoni", category: "Wicket Keeper", base_price: 2.0, stats: "Matches: 250, Runs: 5082, Catches: 142, Stumpings: 42" },
    { name: "Ben Stokes", category: "All-Rounder", base_price: 2.0, stats: "Matches: 45, Runs: 935, Wickets: 28, SR: 135" },
    { name: "Rashid Khan", category: "Bowler", base_price: 1.5, stats: "Matches: 109, Wickets: 139, Econ: 6.3, Best: 4/24" },
    { name: "Jos Buttler", category: "Wicket Keeper", base_price: 2.0, stats: "Matches: 96, Runs: 3223, SR: 148, Centuries: 5" },
    { name: "Andre Russell", category: "All-Rounder", base_price: 1.5, stats: "Matches: 112, Runs: 2262, SR: 174, Wickets: 96" },
    { name: "Suryakumar Yadav", category: "Batsman", base_price: 1.5, stats: "Matches: 139, Runs: 3249, SR: 143, Avg: 32" },
];

function seed() {
    db.serialize(() => {
        db.run(`CREATE TABLE IF NOT EXISTS players (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            base_price REAL NOT NULL,
            status TEXT DEFAULT 'UNSOLD',
            sold_to INTEGER,
            sold_price REAL DEFAULT 0,
            FOREIGN KEY(sold_to) REFERENCES teams(id)
        )`);

        const stmt = db.prepare("INSERT INTO players (name, category, base_price, stats) VALUES (?, ?, ?, ?)");

        // Simple check to prevent duplicates: Delete all first? Or just try insert.
        // For development, let's just DROP and Re-create to be clean? 
        // Or better, just ignore errors if unique. But we don't have unique on Name.
        // Let's use INSERT SELECT WHERE NOT EXISTS pattern or just rely on manual check.
        // Since sqlite3 is async, the loop is tricky.
        // Simplified approach: Serialize the inserts.

        players.forEach(p => {
            // We can't easily check for existence inside the loop without promises. 
            // Let's just blindly insert for now, assuming this script is run once or we don't care about dupes for this demo.
            // OR: delete from players where name = p.name;
            db.run("DELETE FROM players WHERE name = ?", p.name);
            stmt.run(p.name, p.category, p.base_price, p.stats || "", (err) => {
                if (err) console.error(err);
                else console.log("Added " + p.name);
            });
        });

        stmt.finalize(() => {
            console.log("Finalized.");
            db.close();
        });
    });
}

seed();
