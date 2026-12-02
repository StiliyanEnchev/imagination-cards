# Imagination Cards

[**Play the live game**](https://imagination-cards.onrender.com/)

A Cards Against Humanity-style party game where the players write the cards.

**How a round works**
1. One player (the Prompt Writer) has 60s to write a sentence with one blank: `My secret talent is ___`.
2. Everyone else has 60s to fill the blank. Answers are anonymous.
3. The Prompt Writer picks the funniest answer. That player gets 1 point.
4. The role rotates each round. First to 5, 10 or 15 points wins, then the host can play again.

## Run locally
```bash
npm install
npm start
# open http://localhost:3000
```
Open it in two or three browser windows (use a private window for each extra player) to test.
Needs Node 22.13 or newer (uses the built-in SQLite, so there is nothing native to compile). Min 3 players, max 10 per room.

## Play with friends
Create a room, click **Copy** in the waiting room, and send the invite link. Friends open it, register or log in, and land in your room.

## Free hosting (Render)
1. Push this repo to GitHub.
2. On render.com: New > Web Service > pick the repo.
3. Build command `npm install`, start command `npm start`, plan Free.

Live app: [https://imagination-cards.onrender.com/](https://imagination-cards.onrender.com/)

Notes for the free plan: the server sleeps after ~15 min idle (first visit takes ~30s to wake), and the disk is wiped on redeploy/restart, so user accounts and win counts reset. Games in progress live in memory, so a restart ends them. For permanent accounts, use a host with a persistent disk and set `DB_PATH` to a file on it.

## Accounts
Usernames only, no password, by design. Your browser keeps a secret token so a refresh keeps you logged in. Anyone who types your name can log in as you when you are offline, so this is meant for friends, not the public internet.

## Project layout
- `server.js` Express + Socket.IO game server, SQLite accounts
- `public/` the frontend (plain HTML, CSS, JS, no build step)
