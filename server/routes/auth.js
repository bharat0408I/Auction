const express = require('express');
const bcrypt = require('bcrypt');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const router = express.Router();
const dbPath = path.resolve(__dirname, '../database/auction.db');
const db = new sqlite3.Database(dbPath);

// Signup (Only for Participants)
router.post('/signup', (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ error: "Username and password required" });
    }

    const saltRounds = 10;
    const hash = bcrypt.hashSync(password, saltRounds);

    const stmt = db.prepare("INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)");
    stmt.run(username, hash, 'PARTICIPANT', function (err) {
        if (err) {
            if (err.message.includes('UNIQUE constraint failed')) {
                return res.status(409).json({ error: "Username already exists" });
            }
            return res.status(500).json({ error: err.message });
        }
        res.status(201).json({ message: "User created successfully", id: this.lastID });
    });
    stmt.finalize();
});

// Login
router.post('/login', (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ error: "Username and password required" });
    }

    db.get("SELECT * FROM users WHERE username = ?", [username], (err, user) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!user) return res.status(401).json({ error: "Invalid credentials" });

        const match = bcrypt.compareSync(password, user.password_hash);
        if (!match) return res.status(401).json({ error: "Invalid credentials" });

        // Set Session
        req.session.user = {
            id: user.id,
            username: user.username,
            role: user.role,
            team_id: user.team_id
        };

        res.json({ message: "Login successful", user: req.session.user });
    });
});

// Logout
router.post('/logout', (req, res) => {
    req.session.destroy(err => {
        if (err) return res.status(500).json({ error: "Could not log out" });
        res.json({ message: "Logged out" });
    });
});

// Get Current User
router.get('/me', (req, res) => {
    if (req.session.user) {
        res.json({ user: req.session.user });
    } else {
        res.status(401).json({ error: "Not authenticated" });
    }
});

module.exports = router;
