const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.resolve(__dirname, 'database/auction.db');
const db = new sqlite3.Database(dbPath);

// Helper to get full auction state with readable names
// Helper to get full auction state with readable names
function getFullState(callback) {
    db.get(`
        SELECT 
            s.status, s.current_bid_amount as currentBid,
            p.id as pId, p.name as pName, p.category, p.base_price, p.image_url, p.stats,
            t.id as tId, t.name as tName, t.remaining_purse
        FROM auction_state s
        LEFT JOIN players p ON s.current_player_id = p.id
        LEFT JOIN teams t ON s.current_winning_team_id = t.id
        WHERE s.id = 1
    `, (err, row) => {
        if (err || !row) return callback(null);

        const state = {
            status: row.status,
            currentBid: row.currentBid,
            currentPlayer: row.pId ? {
                id: row.pId,
                name: row.pName,
                category: row.category,
                base_price: row.base_price,
                image_url: row.image_url,
                stats: row.stats
            } : null,
            currentBidder: row.tId ? {
                teamId: row.tId,
                teamName: row.tName
            } : null
        };
        callback(state);
    });
}

module.exports = (io) => {
    // Initial Load
    getFullState((state) => {
        if (state) console.log("Auction State Loaded:", state.status);
    });

    io.on('connection', (socket) => {
        console.log('Client:', socket.id);

        // Send current DB state to new client
        getFullState((state) => {
            if (state) socket.emit('auction_update', state);
        });

        // --- MASTER ---
        socket.on('admin_start_player', (playerId) => {
            db.get("SELECT * FROM players WHERE id = ?", [playerId], (err, player) => {
                if (!player) return;

                const startPrice = player.base_price;

                // Update State DB
                db.serialize(() => {
                    db.run(`
                        UPDATE auction_state 
                        SET current_player_id = ?, current_bid_amount = ?, current_winning_team_id = NULL, status = 'ACTIVE' 
                        WHERE id = 1
                    `, [player.id, startPrice], (err) => {
                        if (!err) {
                            getFullState(s => {
                                io.emit('auction_update', s);
                                io.emit('new_activity', `Started: ${player.name} at ${startPrice} Cr`);
                            });
                        }
                    });
                });
            });
        });

        socket.on('admin_reset_player', () => {
            getFullState((state) => {
                // Only allow if ACTIVE or WAITING? Or maybe even SOLD if undoing?
                // Let's restrict to ACTIVE to cancel a round.
                // For "Undo Sold", that's complex (need to refund).
                // Simple Reset: Cancel current round, clear bids.

                const pId = state.currentPlayer ? state.currentPlayer.id : null;
                if (!pId) return;

                db.serialize(() => {
                    // 1. Delete Bids for this player
                    db.run("DELETE FROM bids WHERE player_id = ?", [pId]);

                    // 2. Reset Player Status
                    db.run("UPDATE players SET status = 'UNSOLD' WHERE id = ?", [pId]);

                    // 3. Reset Auction State
                    db.run("UPDATE auction_state SET status = 'WAITING', current_bid_amount = 0, current_winning_team_id = NULL, current_player_id = NULL WHERE id = 1", () => {
                        getFullState(s => {
                            io.emit('auction_update', s);
                            io.emit('new_activity', 'System: Round RESET by Admin');
                        });
                    });
                });
            });
        });

        socket.on('admin_sell_player', (type) => {
            getFullState((state) => {
                if (state.status !== 'ACTIVE') return;

                const player = state.currentPlayer;
                const bidder = state.currentBidder;
                const price = state.currentBid;

                // If Admin manually clicked UNSOLD, trust them (Force Unsold)
                // If Admin clicked SOLD, we MUST have a bidder.
                const intent = type || (bidder ? 'SOLD' : 'UNSOLD'); // Fallback for old clients

                db.serialize(() => {
                    if (intent === 'SOLD') {
                        if (!bidder) {
                            // Admin clicked SOLD but no one bid. This is the bug the user saw.
                            // We should NOT mark it unsold. We should warn.
                            return io.emit('new_activity', `System Error: Cannot SELL ${player.name} - No Bids!`);
                        }

                        // Execute SOLD
                        db.run("UPDATE teams SET remaining_purse = remaining_purse - ? WHERE id = ?", [price, bidder.teamId]);
                        db.run("UPDATE players SET status = 'SOLD', sold_to = ?, sold_price = ?, sold_at = CURRENT_TIMESTAMP WHERE id = ?", [bidder.teamId, price, player.id]);
                        io.emit('new_activity', `${player.name} SOLD to ${bidder.teamName}!`);

                        // Reset State
                        db.run("UPDATE auction_state SET status = 'SOLD' WHERE id = 1", () => {
                            getFullState(s => io.emit('auction_update', s));
                            io.emit('player_sold', {
                                result: 'SOLD',
                                player: player,
                                bidder: bidder,
                                price: price
                            });
                        });

                    } else {
                        // UNSOLD
                        db.run("UPDATE players SET status = 'UNSOLD_PASSED' WHERE id = ?", [player.id]);
                        io.emit('new_activity', `${player.name} UNSOLD.`);

                        // Reset State - CRITICAL FIX: Clear winner/bid so frontend sees UNSOLD
                        db.run("UPDATE auction_state SET status = 'SOLD', current_winning_team_id = NULL, current_bid_amount = 0 WHERE id = 1", () => {
                            getFullState(s => io.emit('auction_update', s));
                            io.emit('player_sold', {
                                result: 'UNSOLD',
                                player: player
                            });
                        });
                    }
                });
            });
        });

        // --- USER ---
        socket.on('admin_warn', (level) => {
            // level: 1 = Going Once, 2 = Going Twice
            getFullState((state) => {
                if (state.status !== 'ACTIVE') return;
                const msg = level === 1 ? "GOING ONCE..." : "GOING TWICE...";
                io.emit('auction_warning', { level, message: msg });
                io.emit('new_activity', `System: ${msg}`);
            });
        });

        socket.on('place_bid', (data) => {
            // data: { userId, teamId, amount }

            // 1. Check if Auction is Active (Fast Fail)
            db.get("SELECT status, current_bid_amount, current_winning_team_id, current_player_id FROM auction_state WHERE id = 1", (err, state) => {
                if (err || !state) return;
                if (state.status !== 'ACTIVE') return;

                const newBid = parseFloat(data.amount);

                // 2. Basic Logic validations
                if (newBid <= state.current_bid_amount) {
                    return socket.emit('error', 'Bid too low - Price updated');
                }
                if (state.current_winning_team_id === data.teamId) {
                    return socket.emit('error', 'You are already the highest bidder');
                }

                // 3. Check Budget (Strict)
                db.get("SELECT remaining_purse, name FROM teams WHERE id = ?", [data.teamId], (err, team) => {
                    if (!team) return;
                    if (team.remaining_purse < newBid) {
                        return socket.emit('error', 'Insufficient Funds');
                    }

                    // 4. ATOMIC UPDATE (The core race condition fix)
                    // We try to update the state ONLY IF the current_bid is still what we thought it was (or less).
                    // Actually, valid rule: SET bid = newBid WHERE bid < newBid AND status='ACTIVE'

                    const updateSql = `
                        UPDATE auction_state 
                        SET current_bid_amount = ?, current_winning_team_id = ? 
                        WHERE id = 1 AND status = 'ACTIVE' AND current_bid_amount < ?
                    `;

                    db.run(updateSql, [newBid, data.teamId, newBid], function (err) {
                        if (err) return console.error(err);

                        // this.changes is 0 if condition failed (Race Condition)
                        if (this.changes === 0) {
                            return socket.emit('error', 'Bid rejected - Price moved up');
                        }

                        // 5. Success! Record the History.
                        db.run("INSERT INTO bids (player_id, team_id, amount) VALUES (?, ?, ?)",
                            [state.current_player_id, data.teamId, newBid]);

                        // Broadcast update
                        getFullState(s => {
                            io.emit('auction_update', s);
                            io.emit('new_activity', `${team.name} bids ${newBid} Cr`);
                        });
                    });
                });
            });
        });
    });
};
