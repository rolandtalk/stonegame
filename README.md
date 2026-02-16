# 剪刀 · 石頭 · 布 (Rock-Paper-Scissors)

Mobile-first web prototype. Open in a browser to play.

## Run the prototype

1. Open `index.html` in a browser (double-click or drag into Chrome/Safari).
2. Or serve the folder and open the URL (e.g. `npx serve .` then visit the shown URL).

## Try two players (same device)

1. Open `index.html` in **two tabs** (or two windows).
2. Tab 1: click **LINE 登入** → enter name → 確認登入. Then click **開局 Host**.
3. Tab 2: click **LINE 登入** → enter another name → 確認登入. You’ll see “可加入的對局” with the host game → click **加入**.
4. Both tabs show the 15s join countdown, then 5s to choose 剪刀/石頭/布. After 5s the result is shown.

## Features (prototype)

- **User**: Mock LINE login (name + placeholder avatar). Real LINE would use LINE Login API.
- **Host / Join**: Host starts a game; others see “可加入的對局” and can join. Multiple games can be listed.
- **Game area**: Shows who is hosting, 15s join countdown, then 5s to pick a card (剪刀/石頭/布), then result.
- **Online users**: “目前在線” lists you and others (others appear when using multiple tabs with BroadcastChannel).
- **History**: “本局主一小時內紀錄” shows results of games hosted by the same host in the last hour.

## Tech

- Single-page: HTML + CSS + JS, no build step.
- Tabs sync via `BroadcastChannel` (same origin). For real multi-device you’d use a server (e.g. WebSocket).
