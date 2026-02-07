# 🛑 Fix: "Invalid ELF Header" on Render

You are seeing this error because **Render is "remembering" (caching) the old Windows files** even though you deleted them from your code.

You need to tell Render to **forget the cache** and start fresh.

## How to Fix It (1 Minute)

1.  Go to your **Render Dashboard**.
2.  Click on your **Auction Web Service**.
3.  Click the blue **"Manual Deploy"** button (top right).
4.  **IMPORTANT:** Select **"Clear Build Cache & Deploy"**.

![Clear Cache](https://render.com/docs/assets/img/docs/deployments/manual-deploy-clear-cache.png)

*(Note: If you don't see this exact button, look for "Deploy" -> "Clear Build Cache" logic in the menu).*

### Why this happens
Render tries to be fast by saving your `node_modules` folder. Since the first time you uploaded, it saved the Windows version. Now it keeps reusing that broken version. "Clear Cache" forces it to download a fresh Linux version.
