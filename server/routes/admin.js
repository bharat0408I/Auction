const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const { isAuthenticated, hasRole } = require('../middleware/authMiddleware');

const router = express.Router();
const dbPath = path.resolve(__dirname, '../database/auction.db');
const db = new sqlite3.Database(dbPath);

// Middleware: All routes here require MASTER role
router.use(isAuthenticated, hasRole('MASTER'));

// 1. Create Team (Updated V2)
router.post('/teams', (req, res) => {
    // total_purse is mapped from UI "purse" or new payload?
    // Let's support both for safety.
    const { name, total_purse, purse, logo_url } = req.body;
    const finalPurse = total_purse || purse;

    if (!name || !finalPurse) {
        return res.status(400).json({ error: "Name and Purse required" });
    }

    const stmt = db.prepare("INSERT INTO teams (name, total_purse, remaining_purse, logo_url) VALUES (?, ?, ?, ?)");
    stmt.run(name, finalPurse, finalPurse, logo_url || '', function (err) {
        if (err) return res.status(500).json({ error: err.message });
        res.status(201).json({ id: this.lastID, name, total_purse: finalPurse });
    });
    stmt.finalize();
});

// NEW: Delete Team
router.post('/teams/delete', (req, res) => {
    const { id } = req.body;
    if (!id) return res.status(400).json({ error: "Team ID required" });

    db.serialize(() => {
        // 1. Unassign users
        db.run("UPDATE users SET team_id = NULL WHERE team_id = ?", [id]);

        // 2. Delete team
        db.run("DELETE FROM teams WHERE id = ?", [id], function (err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: "Team deleted and users unassigned." });
        });
    });
});

// 2. List Teams
router.get('/teams', (req, res) => {
    // Return teams with their players count optionally?
    // Let's keep it simple and just return teams. Frontend can map players to teams.
    db.all("SELECT * FROM teams", (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// 3. List Users
router.get('/users', (req, res) => {
    const sql = `
        SELECT u.id, u.username, u.team_id, t.name as team_name 
        FROM users u 
        LEFT JOIN teams t ON u.team_id = t.id 
        WHERE u.role = 'PARTICIPANT'
    `;
    db.all(sql, (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// NEW: Clear All Participants
router.post('/users/clear', (req, res) => {
    db.run("DELETE FROM users WHERE role = 'PARTICIPANT'", (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "All participants deleted." });
    });
});

// 4. Assign User to Team
router.post('/assign', (req, res) => {
    const { userId, teamId } = req.body;
    if (!userId || !teamId) {
        return res.status(400).json({ error: "User ID and Team ID required" });
    }

    const stmt = db.prepare("UPDATE users SET team_id = ? WHERE id = ? AND role = 'PARTICIPANT'");
    stmt.run(teamId, userId, function (err) {
        if (err) return res.status(500).json({ error: err.message });
        if (this.changes === 0) return res.status(404).json({ error: "User not found or not a participant" });
        res.json({ message: "User assigned to team successfully" });
    });
    stmt.finalize();
});

// NEW: Update Team
router.post('/teams/update', (req, res) => {
    const { id, name, total_purse, logo_url } = req.body;
    if (!id || !name) return res.status(400).json({ error: "ID and Name required" });

    // Note: Changing total_purse might need logic for remaining_purse if auction started. 
    // For simplicity, we update total_purse. If user wants to reset remaining, they should calculate diff.
    // Ideally, we simple update properties.
    db.run("UPDATE teams SET name = ?, total_purse = ?, logo_url = ? WHERE id = ?", [name, total_purse, logo_url, id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Team updated" });
    });
});

// NEW: Unassign User
router.post('/users/unassign', (req, res) => {
    const { userId } = req.body;
    db.run("UPDATE users SET team_id = NULL WHERE id = ?", [userId], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "User unassigned" });
    });
});

// 5. List Players
router.get('/players', (req, res) => {
    db.all("SELECT * FROM players", (err, rows) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(rows);
    });
});

// NEW: Update Player
router.post('/players/update', (req, res) => {
    const { id, name, category, base_price, image_url, stats } = req.body;
    db.run("UPDATE players SET name = ?, category = ?, base_price = ?, image_url = ?, stats = ? WHERE id = ?",
        [name, category, base_price, image_url, stats, id], (err) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: "Player updated" });
        });
});

// NEW: Delete Player
router.post('/players/delete', (req, res) => {
    const { id } = req.body;
    db.run("DELETE FROM players WHERE id = ?", [id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: "Player deleted" });
    });
});

// NEW: Clear All Players (and reset auction state)
router.post('/players/clear', (req, res) => {
    db.serialize(() => {
        db.run("DELETE FROM players", (err) => {
            if (err) return res.status(500).json({ error: err.message });
        });

        // Reset Auction State to WAITING
        db.run("UPDATE auction_state SET current_player_id = NULL, status = 'WAITING', current_bid_amount = 0, current_winning_team_id = NULL WHERE id = 1");

        // Also clear bids if necessary? Maybe not standard, but safer for a full reset.
        db.run("DELETE FROM bids");

        res.json({ message: "All players deleted and auction state reset." });
    });
});

// Import Players (Updated V2)
router.post('/players/import', (req, res) => {
    const { csvData } = req.body;
    if (!csvData) return res.status(400).json({ error: "No data provided" });

    const lines = csvData.split('\n');
    let successCount = 0;

    db.serialize(() => {
        // Updated Insert: name, category, price, image, stats
        const stmt = db.prepare("INSERT INTO players (name, category, base_price, image_url, stats, status) VALUES (?, ?, ?, ?, ?, 'UNSOLD')");

        lines.forEach(line => {
            const parts = line.split(',').map(s => s.trim());
            if (parts.length < 3) return;

            // Check header
            if (parts[0].toLowerCase() === 'name') return;

            // Optional parts
            const name = parts[0];
            const cat = parts[1];
            const price = parseFloat(parts[2]);
            const img = parts[3] || '';
            const stats = parts[4] || '';

            if (name && cat && !isNaN(price)) {
                stmt.run(name, cat, price, img, stats, (err) => {
                    if (!err) successCount++;
                });
            }
        });

        stmt.finalize(() => {
            res.json({ message: `Imported ${successCount} players` });
        });
    });
});

module.exports = router;
