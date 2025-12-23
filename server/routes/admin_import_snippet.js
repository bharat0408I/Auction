const express = require('express');
const router = require('express').Router(); // We will attach this to existing admin router or modify it.

// existing routes...

// NEW: Import Players from CSV Text
// Format: Name, Category, Base Price
router.post('/players/import', (req, res) => {
    const { csvData } = req.body;
    if (!csvData) return res.status(400).json({ error: "No data provided" });

    const lines = csvData.split('\n');
    let successCount = 0;

    db.serialize(() => {
        const stmt = db.prepare("INSERT INTO players (name, category, base_price, status) VALUES (?, ?, ?, 'UNSOLD')");

        lines.forEach((line, index) => {
            if (index === 0 && line.toLowerCase().includes('name')) return; // Skip header
            const parts = line.split(',');
            if (parts.length >= 3) {
                const name = parts[0].trim();
                const cat = parts[1].trim();
                const price = parseFloat(parts[2].trim());

                if (name && cat && !isNaN(price)) {
                    stmt.run(name, cat, price, (err) => {
                        if (!err) successCount++;
                    });
                }
            }
        });

        stmt.finalize(() => {
            res.json({ message: `Processed import. Check logs/db.` });
        });
    });
});
