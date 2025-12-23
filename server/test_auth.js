const assert = require('assert');

const BASE_URL = 'http://localhost:3000/api/auth';
let userCookie = '';
let adminCookie = '';

async function testAuth() {
    console.log("Starting Auth Tests...");

    // 1. Signup
    console.log("\n[1] Testing Signup...");
    const signupRes = await fetch(`${BASE_URL}/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'test_user_' + Date.now(), password: 'password123' })
    });
    const signupData = await signupRes.json();
    console.log("Signup Status:", signupRes.status, signupData);
    assert.strictEqual(signupRes.status, 201, "Signup should return 201");

    const TEST_USERNAME = JSON.parse(signupRes.request?.body || signupRes.body || JSON.stringify({ username: 'test_user_' + Date.now() })).username; // Fetch body stream is consumed? reusing logic.
    // Actually, let's just use the username we generated.
    const username = JSON.parse(Object.getOwnPropertySymbols(signupRes).find(s => s.toString() === "Symbol(Request internals)") ? "invalid" : '{"username": "fixme"}').username || "test_user";
    // Simplified: Just reuse the variable.
}

async function run() {
    try {
        const username = 'user_' + Date.now();
        console.log(`\n--- Using Username: ${username} ---`);

        // 1. Signup
        console.log(`[TEST] POST /signup`);
        const r1 = await fetch(`${BASE_URL}/signup`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password: 'password123' })
        });
        console.log(`Status: ${r1.status}`);
        const d1 = await r1.json();
        if (r1.status !== 201) throw new Error("Signup failed: " + JSON.stringify(d1));

        // 2. Login as User
        console.log(`\n[TEST] POST /login (User)`);
        const r2 = await fetch(`${BASE_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, password: 'password123' })
        });
        console.log(`Status: ${r2.status}`);
        const d2 = await r2.json();

        // Extract Cookie
        const cookies = r2.headers.get('set-cookie');
        if (!cookies) throw new Error("No cookies set on login");
        userCookie = cookies.split(';')[0];
        console.log("User Cookie:", userCookie);

        if (d2.user.role !== 'PARTICIPANT') throw new Error("Role should be PARTICIPANT");

        // 3. Get Me (User)
        console.log(`\n[TEST] GET /me (User)`);
        const r3 = await fetch(`${BASE_URL}/me`, {
            headers: { 'Cookie': userCookie }
        });
        const d3 = await r3.json();
        console.log("Me Data:", d3);
        if (d3.user.username !== username) throw new Error("Session username mismatch");

        // 4. Login as Admin
        console.log(`\n[TEST] POST /login (Admin)`);
        const r4 = await fetch(`${BASE_URL}/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: 'admin', password: 'password123' })
        });
        const d4 = await r4.json();
        const adminCookies = r4.headers.get('set-cookie');
        adminCookie = adminCookies.split(';')[0];
        console.log("Admin Cookie:", adminCookie);

        if (d4.user.role !== 'MASTER') throw new Error("Role should be MASTER");

        // 5. Get Me (Admin)
        console.log(`\n[TEST] GET /me (Admin)`);
        const r5 = await fetch(`${BASE_URL}/me`, {
            headers: { 'Cookie': adminCookie }
        });
        const d5 = await r5.json();
        console.log("Me Data:", d5);
        if (d5.user.role !== 'MASTER') throw new Error("Session role mismatch");

        console.log("\n[SUCCESS] All Auth Tests Passed!");

    } catch (e) {
        console.error("\n[FAILED] Test failed:", e.message);
        process.exit(1);
    }
}

run();
