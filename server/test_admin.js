const assert = require('assert');

const BASE_URL = 'http://localhost:3000/api';
let adminCookie = '';
let teamId = 0;
let userId = 0;

async function run() {
    try {
        console.log("Starting Admin API Tests...");

        // 1. Login as Admin
        const loginRes = await fetch(`${BASE_URL}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'admin', password: 'password123' })
        });
        const loginData = await loginRes.json();
        adminCookie = loginRes.headers.get('set-cookie').split(';')[0];
        console.log("[1] Admin Logged In", loginData.user.username);

        // 2. Create Team
        console.log("\n[2] Creating Team...");
        const teamRes = await fetch(`${BASE_URL}/admin/teams`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Cookie': adminCookie },
            body: JSON.stringify({ name: 'Mumbai Indians', purse: 100 })
        });
        const teamData = await teamRes.json();
        console.log("Team Created:", teamData);
        assert.strictEqual(teamRes.status, 201);
        teamId = teamData.id;

        // 3. Get Users (Find our test user from previous step, or pick first)
        console.log("\n[3] Fetching Users...");
        const usersRes = await fetch(`${BASE_URL}/admin/users`, {
            headers: { 'Cookie': adminCookie }
        });
        const usersData = await usersRes.json();
        console.log(`Found ${usersData.length} users`);

        if (usersData.length > 0) {
            userId = usersData[0].id;
            console.log(`Targeting User ID: ${userId} (${usersData[0].username})`);

            // 4. Assign Team
            console.log("\n[4] Assigning User to Team...");
            const assignRes = await fetch(`${BASE_URL}/admin/assign`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Cookie': adminCookie },
                body: JSON.stringify({ userId, teamId })
            });
            const assignData = await assignRes.json();
            console.log("Assignment Status:", assignRes.status, assignData);
            assert.strictEqual(assignRes.status, 200);

            // 5. Verify Assignment
            console.log("\n[5] Verifying Assignment...");
            const verifyRes = await fetch(`${BASE_URL}/admin/users`, {
                headers: { 'Cookie': adminCookie }
            });
            const verifyData = await verifyRes.json();
            const targetUser = verifyData.find(u => u.id === userId);
            console.log("Updated User:", targetUser);
            assert.strictEqual(targetUser.team_id, teamId);
            assert.strictEqual(targetUser.team_name, 'Mumbai Indians');
        } else {
            console.log("No users to assign. Skipping assignment test.");
        }

        console.log("\n[SUCCESS] Admin API Tests Passed!");

    } catch (e) {
        console.error("\n[FAILED]", e);
        process.exit(1);
    }
}

run();
