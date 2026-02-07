const socket = io();
let user = null;
let myTeam = null;
let currentAuction = null;

// INIT
async function init() {
    try {
        const res = await fetch('/api/auth/me');
        if (!res.ok) return window.location.href = '/login.html';
        const data = await res.json();
        user = data.user;

        if (user.role !== 'PARTICIPANT') window.location.href = '/admin.html';

        if (user.team_id) {
            await loadTeamInfo();
        } else {
            console.warn("No team assigned");
        }

        refreshLeaderboard();
        refreshStats(); // Initial load

    } catch (e) { console.error(e); }
}

async function loadTeamInfo() {
    try {
        const res = await fetch('/api/my-team');
        if (res.ok) {
            myTeam = await res.json();
            document.getElementById('myTeamName').textContent = myTeam.name;
            document.getElementById('myPurseDisplay').textContent = myTeam.remaining_purse.toFixed(2) + " CR";
            if (myTeam.logo_url) document.getElementById('myLogo').src = myTeam.logo_url;
        } else {
            console.warn("My Team load failed:", res.status);
            showError("You are not assigned to a team.<br>Please contact the Admin.");
            document.getElementById('myTeamName').textContent = "NO TEAM";
            disableControls(true);
        }
    } catch (e) {
        console.error(e);
        showError("Connection Error: " + e.message);
    }
}

function showError(msg) {
    const overlay = document.getElementById('soldOverlay');
    overlay.style.display = 'flex';
    overlay.style.background = 'rgba(0,0,0,0.95)';
    overlay.innerHTML = `<div style="text-align:center;">
        <h1 style="color:#ef4444; font-size:3rem; margin:0;">⚠️ ERROR</h1>
        <p style="font-size:1.5rem; color:#fff;">${msg}</p>
        <button onclick="location.reload()" style="margin-top:20px; padding:10px 20px; background:#334155; color:white; border:none; border-radius:5px; cursor:pointer;">Retry</button>
    </div>`;
}

// SOCKETS
socket.on('auction_update', (state) => {
    currentAuction = state;
    renderArena(state);

    // Auto-refresh data on state changes
    if (state.status === 'SOLD' || state.status === 'ACTIVE') {
        refreshLeaderboard();
    }
});

socket.on('player_sold', (data) => {
    showSoldScreen(data);
    setTimeout(() => {
        refreshStats();
        loadTeamInfo(); // Update my purse immediately
        refreshLeaderboard();
    }, 1000);
});

socket.on('auction_warning', (data) => {
    // FORCE DISPLAY with flex and high z-index
    const overlay = document.getElementById('warningOverlay');
    const text = document.getElementById('warningText');
    if (overlay && text) {
        overlay.style.display = 'flex';
        overlay.style.zIndex = '9999';
        text.textContent = data.message;

        // Hide after 2 seconds
        setTimeout(() => {
            overlay.style.display = 'none';
        }, 2500);
    }
});

socket.on('error', (msg) => {
    alert(msg);
});


// RENDER UI
function renderArena(state) {
    const waiting = document.getElementById('waitingScreen');
    const active = document.getElementById('activePlayer');
    const sold = document.getElementById('soldOverlay');

    if (state.status === 'WAITING') {
        waiting.style.display = 'block';
        active.style.display = 'none';
        sold.style.display = 'none';
        return;
    }

    if (state.status === 'ACTIVE') {
        waiting.style.display = 'none';
        active.style.display = 'flex';
        sold.style.display = 'none';

        // Player Info
        const p = state.currentPlayer;
        document.getElementById('pName').textContent = p.name;
        document.getElementById('pRole').textContent = roleIcon(p.category);

        const img = document.getElementById('pImg');
        img.src = p.image_url || `https://via.placeholder.com/300?text=${p.name}`;

        // Stats
        if (p.stats) renderStats(p.stats);

        // Bid Info
        // Bid Info
        const bidParams = document.getElementById('bidVal');
        const oldVal = bidParams.textContent;
        const newVal = state.currentBid + " CR";

        if (oldVal !== newVal) {
            bidParams.textContent = newVal;
            const bidBox = document.getElementById('bidBox');
            // Trigger reflow
            bidBox.classList.remove('flash-bid');
            void bidBox.offsetWidth;
            bidBox.classList.add('flash-bid');
        }

        // Leader
        const leaderDiv = document.getElementById('bidLeader');
        const cardBox = document.getElementById('playerCard');

        if (state.currentBidder) {
            leaderDiv.textContent = state.currentBidder.teamName;

            // Type safe check
            const isMyTeam = Number(state.currentBidder.teamId) === Number(user.team_id);

            if (isMyTeam) {
                cardBox.style.borderColor = "#4ade80";
                cardBox.style.boxShadow = "0 0 30px rgba(74, 222, 128, 0.3)";
                disableControls(true);
            } else {
                cardBox.style.borderColor = "#fbbf24";
                cardBox.style.boxShadow = "none";
                disableControls(false);
            }
        } else {
            leaderDiv.textContent = "NO BIDS";
            cardBox.style.borderColor = "rgba(255,255,255,0.15)";
            disableControls(false);
        }
    }
}

function showSoldScreen(data) {
    const sold = document.getElementById('soldOverlay');
    const detail = document.getElementById('soldDetails');
    // Use data if available (new logic), fallback to currentAuction state (old logic safety)
    const isSold = data ? (data.result === 'SOLD') : (currentAuction && currentAuction.currentBidder);

    sold.style.display = 'flex';

    if (isSold) {
        // SOLD UI
        const teamName = data ? data.bidder.teamName : currentAuction.currentBidder.teamName;
        const price = data ? data.price : currentAuction.currentBid;

        detail.innerHTML = `
            <div>Sold to <span style="color:#22d3ee">${teamName}</span></div>
            <div class="slam-text" style="font-size:4rem; font-family:'Teko'; color:white; margin-top:20px; text-shadow: 0 0 20px rgba(34, 211, 238, 0.5);">${price} CR</div>
        `;

        // Trigger Confetti
        if (window.confetti) {
            confetti({
                particleCount: 150,
                spread: 70,
                origin: { y: 0.6 },
                colors: ['#ef4444', '#22d3ee', '#fbbf24']
            });
        }
    } else {
        // UNSOLD UI - BIG RED TEXT
        detail.innerHTML = `
            <div style="font-size:5rem; font-weight:bold; color:#ef4444; font-family:'Teko'; text-shadow: 0 0 30px rgba(239, 68, 68, 0.6); letter-spacing: 2px;">
                UNSOLD
            </div>
        `;
    }

    setTimeout(() => {
        sold.style.display = 'none';
        // Clear text to prevent flicker on next show
        detail.innerHTML = '';
    }, 3500);
}

function renderStats(statsStr) {
    const container = document.getElementById('pStats');
    container.innerHTML = '';

    if (!statsStr) return;
    const parts = statsStr.split(/[,|\n]+/).map(s => s.trim()).filter(s => s.length > 0);

    parts.forEach(part => {
        const item = document.createElement('div');
        item.className = 'stat-box';
        let [k, v] = part.split(':');
        if (!v) { v = k; k = ''; }
        item.innerHTML = `<div class="sb-label">${k ? k.trim() : ''}</div><div class="sb-val">${v ? v.trim() : ''}</div>`;
        container.appendChild(item);
    });
}

function roleIcon(cat) {
    if (!cat) return '🏏';
    const c = cat.toLowerCase();
    if (c.includes('batter')) return '🏏';
    if (c.includes('bowler')) return '⚾';
    if (c.includes('all')) return '⚔️';
    if (c.includes('keeper')) return '🧤';
    return '🏏';
}

function disableControls(bool) {
    const btns = document.querySelectorAll('.btn-bid');
    btns.forEach(b => b.disabled = bool);
}

// ACTIONS
function placeBid(increment) {
    if (!currentAuction || !myTeam) return;
    const nextBid = (parseFloat(currentAuction.currentBid) + increment).toFixed(2);

    if (parseFloat(nextBid) > myTeam.remaining_purse) {
        alert("Insufficient Purse!");
        return;
    }

    socket.emit('place_bid', {
        userId: user.id,
        teamId: user.team_id,
        amount: nextBid
    });
}

// DATA FETCHERS
async function refreshStats() {
    const res = await fetch('/api/stats');
    if (res.ok) {
        const data = await res.json();
        const me = document.getElementById('statMostExpensive');
        if (data.mostExpensive) {
            const p = data.mostExpensive;
            me.innerHTML = `
                <img src="${p.image_url || ''}" class="stat-img">
                <div class="stat-info">
                    <h3>${p.name}</h3>
                    <p>${p.team_name}</p>
                </div>
                <div class="chip" style="margin-left:auto;">${p.sold_price} CR</div>
            `;
        }
        const ls = document.getElementById('statLastSold');
        if (data.lastSold) {
            const p = data.lastSold;
            ls.innerHTML = `
                <img src="${p.image_url || ''}" class="stat-img">
                <div class="stat-info">
                    <h3>${p.name}</h3>
                    <p>${p.team_name}</p>
                </div>
                <div class="chip" style="margin-left:auto;">${p.sold_price} CR</div>
            `;
        }

        // Ticker
        if (data.recentBuys && data.recentBuys.length > 0) {
            const tick = document.getElementById('recentBuysTicker');
            tick.innerHTML = data.recentBuys.map(b =>
                `<div class="ticker-item">
                    <span style="color:#22d3ee">${b.name}</span> 
                    <span style="color:#94a3b8">sold to</span>
                    <span style="color:#fbbf24">${b.team_name}</span>
                    <span class="t-price">${b.sold_price} CR</span>
                </div>`
            ).join('');
        }
    }
}

async function refreshLeaderboard() {
    const res = await fetch('/api/leaderboard');
    if (res.ok) {
        const teams = await res.json();
        const list = document.getElementById('purseList');
        list.innerHTML = '';

        teams.forEach(t => {
            const row = document.createElement('div');
            row.className = 'team-row';
            row.style.cursor = 'pointer';
            // Enable clicking to view other squad
            row.onclick = () => viewOtherSquad(t.id, t.name);

            row.innerHTML = `
                <img src="${t.logo_url}" class="team-logo" onerror="this.src='https://via.placeholder.com/30'">
                <div class="team-name">${t.name}</div>
                <div class="team-purse">${t.remaining_purse.toFixed(2)}</div>
            `;
            list.appendChild(row);
        });
    }
}

// SQUAD VIEW
async function viewSquad() {
    const res = await fetch('/api/my-squad');
    const players = await res.json();
    showSquadModal("MY PLAYER SQUAD", players, true);
}

async function viewOtherSquad(teamId, teamName) {
    const res = await fetch(`/api/teams/${teamId}/squad`);
    const players = await res.json();
    showSquadModal(`${teamName} SQUAD`, players, false);
}

function showSquadModal(title, players, allowDownload) {
    const list = document.getElementById('squadListContainer');
    document.getElementById('squadModal').style.display = 'flex';
    document.querySelector('#squadModal .header-strip span').textContent = title;

    // Toggle Download
    const dlBtn = document.querySelector('#squadModal button[onclick="downloadSquad()"]');
    if (dlBtn) dlBtn.style.display = allowDownload ? 'inline-block' : 'none';

    if (players.length === 0) {
        list.innerHTML = `<div style="padding:20px; color:#94a3b8; text-align:center;">No players bought yet.</div>`;
        return;
    }

    list.innerHTML = players.map(p => `
        <div style="display:flex; justify-content:space-between; padding:12px; border-bottom:1px solid rgba(255,255,255,0.1); align-items:center;">
             <div style="display:flex; flex-direction:column; gap:4px;">
                <span style="font-weight:bold; color:#fff; font-size:1.1rem;">${p.name}</span>
                <span style="font-size:0.85rem; color:#94a3b8; text-transform:uppercase; letter-spacing:0.5px;">${p.category || 'PLAYER'}</span>
            </div>
            <span style="color:#4ade80; font-family:'Teko'; font-size:1.4rem;">${p.sold_price || p.base_price} CR</span>
        </div>
    `).join('');

    if (allowDownload) window.lastSquad = players;
}

function closeSquad() {
    document.getElementById('squadModal').style.display = 'none';
}

function downloadSquad() {
    if (!window.lastSquad) return;
    let txt = "SQUAD LIST\n\n";
    window.lastSquad.forEach(p => txt += `${p.name} (${p.category}) - ${p.sold_price} CR\n`);
    const blob = new Blob([txt], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'squad.txt';
    a.click();
}

// Keyboard
document.addEventListener('keydown', e => {
    if (e.key === '1') placeBid(0.2);
    if (e.key === '2') placeBid(0.5);
    if (e.key === '3') placeBid(1.0);
});

// Run
init();
setInterval(loadTeamInfo, 5000);
