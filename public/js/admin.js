// Check authentication
async function checkAuth() {
    try {
        const res = await fetch('/api/auth/me');
        if (res.status !== 200) window.location.href = '/index.html';
        const data = await res.json();
        if (data.user.role !== 'MASTER') {
            alert("Unlimited Power! ... requires Admin Access.");
            window.location.href = '/index.html';
        }
        document.getElementById('username').textContent = data.user.username;
    } catch (e) {
        window.location.href = '/index.html';
    }
}

// --- LOADERS ---
async function loadTeams() {
    // Parallel Fetch for efficiency
    const [resTeams, resPlayers] = await Promise.all([
        fetch('/api/admin/teams'),
        fetch('/api/admin/players')
    ]);
    const teams = await resTeams.json();
    const players = await resPlayers.json();

    const list = document.getElementById('teamsList');
    const select = document.getElementById('teamSelect');

    if (list) list.innerHTML = '';
    if (select) select.innerHTML = '<option value="">Select Team</option>';

    teams.forEach(t => {
        // Dropdown
        if (select) {
            const opt = document.createElement('option');
            opt.value = t.id;
            opt.textContent = t.name;
            select.appendChild(opt);
        }

        // Filter players for this team
        const teamPlayers = players.filter(p => p.sold_to === t.id);

        if (list) {
            const d = document.createElement('div');
            d.className = 'card';
            d.style.display = 'flex';
            d.style.flexDirection = 'column';

            // Squad HTML
            let squadHtml = `<div style="margin-top: 1rem; background: #f8fafc; padding: 0.5rem; border-radius: 6px;">
                <h4 style="margin: 0 0 0.5rem 0; font-size: 0.8rem; color: #64748b;">ALLOTTED PLAYERS (${teamPlayers.length})</h4>
                <div style="font-size: 0.85rem; max-height: 100px; overflow-y: auto;">`;

            if (teamPlayers.length === 0) squadHtml += `<div style="color:#cbd5e1; font-style:italic;">No players yet</div>`;
            else {
                teamPlayers.forEach(tp => {
                    squadHtml += `<div style="border-bottom: 1px solid #e2e8f0; padding: 2px 0;">${tp.name} <span style="color:#16a34a; float:right;">${tp.sold_price || 0} Cr</span></div>`;
                });
            }
            squadHtml += `</div></div>`;

            d.innerHTML = `
                <div style="display: flex; align-items: center; gap: 1rem; margin-bottom: 1rem;">
                    ${t.logo_url ? `<img src="${t.logo_url}" width="50" height="50" style="border-radius: 8px; object-fit: cover;">` : `<div style="width: 50px; height: 50px; background: #e2e8f0; border-radius: 8px;"></div>`}
                    <div style="flex: 1;">
                        <h3 style="margin: 0;">${t.name}</h3>
                        <div style="color: #64748b; font-size: 0.9rem;">Purse: ${t.remaining_purse} Cr</div>
                    </div>
                </div>
                ${squadHtml}
                <div style="margin-top: auto; display: flex; gap: 0.5rem; padding-top: 1rem;">
                    <button class="btn-ghost" style="flex:1; padding: 0.5rem;" onclick='openEditTeam(${JSON.stringify(t)})'>Edit</button>
                    <button class="btn-danger" style="flex:1; padding: 0.5rem;" onclick="deleteTeam(${t.id})">Delete</button>
                </div>
            `;
            list.appendChild(d);
        }
    });
}

async function loadPlayers() {
    try {
        const res = await fetch('/api/admin/players');
        const data = await res.json();

        const list = document.getElementById('playersList');
        const select = document.getElementById('playerSelect');

        if (list) list.innerHTML = '';

        if (select) {
            select.innerHTML = '<option value="">Select Player...</option>';
            // Filter: Show players that do NOT start with SOLD (waits for UNSOLD, UNSOLD_PASSED, etc)
            const unsold = data.filter(p => !p.status.startsWith('SOLD'));

            unsold.forEach(p => {
                const opt = document.createElement('option');
                opt.value = p.id;
                opt.textContent = `${p.name} (${p.category})`;
                select.appendChild(opt);
            });
        }

        if (list) {
            data.forEach(p => {
                const safeP = JSON.stringify(p).replace(/'/g, "&#39;");
                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>
                        <div style="display: flex; align-items: center; gap: 10px;">
                            ${p.image_url ? `<img src="${p.image_url}" width="30" height="30" style="border-radius: 50%;">` : ''}
                            <span>${p.name}</span>
                        </div>
                    </td>
                    <td>${p.category}</td>
                    <td>${p.base_price} Cr</td>
                    <td><span style="padding: 2px 8px; border-radius: 10px; background: ${p.status.startsWith('SOLD') ? '#dcfce7; color: #166534;' : '#f1f5f9; color: #64748b;'}">${p.status}</span></td>
                    <td>
                        <button onclick='openEditPlayer(${safeP})' style="color:#2563eb; border:none; background:none; cursor:pointer; margin-right:0.5rem;">Edit</button>
                        <button onclick="deletePlayer(${p.id})" style="color:red; border:none; background:none; cursor:pointer;">Delete</button>
                    </td>
                `;
                list.appendChild(tr);
            });
        }
    } catch (e) {
        console.error("Load players error:", e);
    }
}

async function loadUsers() {
    const res = await fetch('/api/admin/users');
    const users = await res.json();
    const list = document.getElementById('usersList');
    const select = document.getElementById('userSelect');

    if (select) select.innerHTML = '<option value="">Select User</option>';
    if (list) list.innerHTML = '';

    if (list && select) {
        const table = document.createElement('table');
        table.innerHTML = `<thead><tr><th>User</th><th>Active Team</th><th>Action</th></tr></thead><tbody></tbody>`;
        const tbody = table.querySelector('tbody');

        users.forEach(u => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${u.username}</td>
                <td>${u.team_name || '<span style="color:#aaa;">--</span>'}</td>
                <td>
                    ${u.team_id ? `<button onclick="unassignUser(${u.id})" style="color: #d97706; border:none; background:none; cursor:pointer;">Unassign</button>` : ''}
                </td>
            `;
            tbody.appendChild(tr);

            const opt = document.createElement('option');
            opt.value = u.id;
            opt.textContent = u.username;
            select.appendChild(opt);
        });
        list.appendChild(table);
    }
}

// --- EDIT HANDLERS ---
function openEditTeam(team) {
    document.getElementById('editTeamId').value = team.id;
    document.getElementById('editTeamName').value = team.name;
    document.getElementById('editTeamPurse').value = team.total_purse;
    document.getElementById('editTeamLogo').value = team.logo_url || '';
    document.getElementById('editTeamModal').style.display = 'flex';
}

async function submitEditTeam() {
    const id = document.getElementById('editTeamId').value;
    const name = document.getElementById('editTeamName').value;
    const total_purse = document.getElementById('editTeamPurse').value;
    const logo_url = document.getElementById('editTeamLogo').value;

    await fetch('/api/admin/teams/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, name, total_purse, logo_url })
    });
    document.getElementById('editTeamModal').style.display = 'none';
    loadTeams();
}

function openEditPlayer(p) {
    document.getElementById('editPlayerId').value = p.id;
    document.getElementById('editPlayerName').value = p.name;
    document.getElementById('editPlayerCat').value = p.category;
    document.getElementById('editPlayerBase').value = p.base_price;
    document.getElementById('editPlayerImg').value = p.image_url || '';
    document.getElementById('editPlayerStats').value = p.stats || '';
    document.getElementById('editPlayerModal').style.display = 'flex';
}

async function submitEditPlayer() {
    const id = document.getElementById('editPlayerId').value;
    const name = document.getElementById('editPlayerName').value;
    const category = document.getElementById('editPlayerCat').value;
    const base_price = document.getElementById('editPlayerBase').value;
    const image_url = document.getElementById('editPlayerImg').value;
    const stats = document.getElementById('editPlayerStats').value;

    await fetch('/api/admin/players/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, name, category, base_price, image_url, stats })
    });
    document.getElementById('editPlayerModal').style.display = 'none';
    loadPlayers();
}

async function unassignUser(userId) {
    if (confirm("Unassign this user?")) {
        await fetch('/api/admin/users/unassign', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId })
        });
        loadUsers();
    }
}

// --- ACTIONS ---
async function createTeam() {
    const name = document.getElementById('newTeamName').value;
    const purse = document.getElementById('newTeamPurse').value;
    const logo = document.getElementById('newTeamLogo').value;

    await fetch('/api/admin/teams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, total_purse: purse, logo_url: logo })
    });
    document.getElementById('newTeamName').value = '';
    loadTeams();
}

async function clearUsers() {
    if (confirm("DANGER: Delete ALL participants?")) {
        await fetch('/api/admin/users/clear', { method: 'POST' });
        loadUsers();
    }
}

async function deleteTeam(id) {
    if (confirm("Are you sure you want to delete this Team? Users will be unassigned.")) {
        await fetch('/api/admin/teams/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id })
        });
        loadTeams();
        loadUsers();
    }
}

async function assignUser() {
    const u = document.getElementById('userSelect').value;
    const t = document.getElementById('teamSelect').value;
    if (!u || !t) return alert("Select both");

    await fetch('/api/admin/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: u, teamId: t })
    });
    loadUsers();
}

async function deletePlayer(id) {
    if (confirm("Delete player?")) {
        await fetch('/api/admin/players/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id })
        });
        loadPlayers();
    }
}

async function clearPlayers() {
    if (confirm("DANGER: Delete ALL players? This action cannot be undone.")) {
        await fetch('/api/admin/players/clear', { method: 'POST' });
        loadPlayers();
    }
}

async function importPlayers() {
    const csv = document.getElementById('csvInput').value;
    if (!csv) return alert("No CSV");

    const res = await fetch('/api/admin/players/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvData: csv })
    });
    const d = await res.json();
    alert(d.message);
    loadPlayers();
}

// --- SOCKET ---
const socket = io();

socket.on('connect', () => console.log('Admin connected'));

socket.on('auction_update', (state) => {
    updateAuctionUI(state);
    if (state.status.startsWith('SOLD') || state.status.includes('PASSED')) {
        loadTeams();
        loadPlayers();
    }
});

socket.on('new_activity', (msg) => {
    const feed = document.getElementById('auctionFeed');
    if (feed) {
        const d = document.createElement('div');
        d.textContent = `> ${msg}`;
        feed.prepend(d);
    }
});

function startAuction() {
    const pid = document.getElementById('playerSelect').value;
    if (!pid) return alert("Select player");
    socket.emit('admin_start_player', pid);
}

function resetRound() {
    if (confirm("Reset Round?")) socket.emit('admin_reset_player');
}

function sellPlayer(type) {
    if (confirm(`Confirm ${type}?`)) socket.emit('admin_sell_player', type);
}

function sendWarning(level) {
    socket.emit('admin_warn', level);
}

function updateAuctionUI(state) {
    // Only update if elements exist (Dashboard tab)
    const monitor = document.getElementById('activeMonitor');
    if (!monitor) return;

    if (state.status === 'ACTIVE') {
        monitor.style.display = 'block';
        document.getElementById('liveName').textContent = state.currentPlayer.name;
        document.getElementById('liveBase').textContent = `Base: ${state.currentPlayer.base_price} Cr`;
        document.getElementById('liveBid').textContent = state.currentBid + " Cr";
        document.getElementById('liveHolder').textContent = state.currentBidder ? state.currentBidder.teamName : "--";
    } else {
        monitor.style.display = 'none';
        // Cleanup visuals
        document.getElementById('playerSelect').value = '';
    }
}

// Init
checkAuth();
loadTeams();
loadUsers();
loadPlayers();
