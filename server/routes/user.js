const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const { isAuthenticated } = require('../middleware/authMiddleware');

const router = express.Router();
const dbPath = path.resolve(__dirname, '../database/auction.db');
const db = new sqlite3.Database(dbPath);

// Get My Team Info
router.get('/my-team', isAuthenticated, (req, res) => {
    const userIds = req.session.user.id;

    // We can join user and team
    db.get(`
        SELECT t.* 
        FROM teams t 
        JOIN users u ON u.team_id = t.id 
        WHERE u.id = ?
    `, [userIds], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!row) return res.status(404).json({ error: "No team assigned" });
        res.json(row);
    });
});

// Get Team Squad (Public)
router.get('/teams/:id/squad', isAuthenticated, (req, res) => {
    db.all("SELECT * FROM players WHERE sold_to = ?", [req.params.id], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// 2. My Squad
router.get('/my-squad', isAuthenticated, (req, res) => {
    if (!req.session.user.team_id) return res.json([]);

    db.all("SELECT * FROM players WHERE sold_to = ?", [req.session.user.team_id], (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// 3. Leaderboard (Purse Remaining)
router.get('/leaderboard', (req, res) => {
    db.all("SELECT id, name, logo_url, total_purse, remaining_purse FROM teams ORDER BY remaining_purse DESC", (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// 4. Global Stats (Most Expensive & Last Sold)
router.get('/stats', (req, res) => {
    const stats = {};

    db.serialize(() => {
        // Most Expensive
        db.get(`
            SELECT p.id, p.name, p.sold_price, p.image_url, t.name as team_name, t.logo_url as team_logo
            FROM players p
            LEFT JOIN teams t ON p.sold_to = t.id
            WHERE p.status = 'SOLD'
            ORDER BY p.sold_price DESC
            LIMIT 1
        `, (err, row) => {
            if (!err) stats.mostExpensive = row;

            // Last Sold (Assuming highest ID is latest? Or add timestamp? 
            // For now, let's assume we can rely on ID or just fetch players. 
            // Better: 'sold_to' IS NOT NULL. But insertion order is roster order.
            // We don't have a 'sold_at' timestamp.
            // Workaround: We track auction logic.
            // But for persistent DB, let's just pick the last updated? 
            // Rowid is usually stable. Let's assume ID is not sold time.
            // Actually, we don't have sold_time.
            // I will pick a random sold player or the one with highest ID that is sold?
            // Let's assume linear auction order for now (Order by ID).
            db.get(`
                SELECT p.id, p.name, p.sold_price, p.image_url, t.name as team_name, t.logo_url as team_logo
                FROM players p
                LEFT JOIN teams t ON p.sold_to = t.id
                WHERE p.status = 'SOLD'
                ORDER BY p.sold_at DESC
                LIMIT 1
            `, (err2, row2) => {
                if (!err2) stats.lastSold = row2;

                // Recent Buys (Ticker)
                db.all(`
                    SELECT p.name, p.sold_price, t.name as team_name
                    FROM players p
                    JOIN teams t ON p.sold_to = t.id
                    WHERE p.status = 'SOLD'
                    ORDER BY p.sold_at DESC
                    LIMIT 10
                `, (err3, rows3) => {
                    stats.recentBuys = rows3 || [];
                    res.json(stats);
                });
            });
        });
    });
});

module.exports = router;
