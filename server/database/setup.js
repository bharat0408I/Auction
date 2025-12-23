const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const path = require('path');

const dbPath = path.resolve(__dirname, 'auction.db');
const db = new sqlite3.Database(dbPath);

console.log('Setting up database at:', dbPath);

function createTables() {
    return new Promise((resolve, reject) => {
        db.serialize(() => {
            db.run(`CREATE TABLE IF NOT EXISTS teams (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                total_purse REAL DEFAULT 0,
                remaining_purse REAL DEFAULT 0
            )`);

            db.run(`CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT CHECK(role IN ('MASTER', 'PARTICIPANT')) NOT NULL DEFAULT 'PARTICIPANT',
                team_id INTEGER,
                FOREIGN KEY(team_id) REFERENCES teams(id)
            )`, (err) => {
                if (err) reject(err);
                else resolve();
            });
        });
    });
}

function seedMaster() {
    return new Promise((resolve, reject) => {
        const masterUsername = 'admin';
        const masterPassword = 'password123';
        const saltRounds = 10;

        db.get("SELECT * FROM users WHERE role = 'MASTER'", (err, row) => {
            if (err) return reject(err);

            if (!row) {
                console.log("Master user not found. Creating...");
                const hash = bcrypt.hashSync(masterPassword, saltRounds);
                const stmt = db.prepare("INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)");
                stmt.run(masterUsername, hash, 'MASTER', (err) => {
                    stmt.finalize();
                    if (err) reject(err);
                    else {
                        console.log("Master user created: admin / password123");
                        resolve();
                    }
                });
            } else {
                console.log("Master user already exists.");
                resolve();
            }
        });
    });
}

// Run sequence
createTables()
    .then(() => {
        console.log("Tables ready.");
        return seedMaster();
    })
    .then(() => {
        console.log("Seeding complete.");
        db.close(() => console.log("Database closed."));
    })
    .catch(err => {
        console.error("Setup failed:", err);
        db.close();
    });
