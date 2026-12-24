# Legends of the Arena – Online backend (prototype)

This folder adds the first real backend layer. The game remains hosted on GitHub Pages; this Node service handles authenticated lobby APIs and WebSocket room updates.

## Architecture
- Static game: GitHub Pages
- Accounts and persistent data: Supabase Auth + Postgres
- API and WebSocket relay: Node.js + Express + ws (deploy as a Render Web Service)
- Secrets: only stored in the server host's environment settings. Never put the Supabase service-role key in index.html.

## Setup
1. Create a Supabase project.
2. Open SQL Editor and run `supabase/schema.sql`.
3. In Supabase Authentication settings, enable email/password sign-in. Configure allowed redirect URLs for the GitHub Pages game URL.
4. Create a Render Web Service from this repository. Set its Root Directory to `server`, Build Command to `npm install`, Start Command to `npm start`.
5. Add environment variables from `server/.env.example` in Render. Use the Supabase Project URL, anon key, and service-role key. Keep the service-role key private.
6. Set `ALLOWED_ORIGINS` to the exact GitHub Pages origin and any local development origin.
7. After deploy, check `https://YOUR-SERVICE.onrender.com/health`.

## Current implementation status
- Implemented in this first backend commit: health endpoint, Supabase JWT verification, profile bootstrap, public/private lobby creation, invite-code join, ready state, leave/host handoff, lobby listing, WebSocket authentication, lobby subscriptions, heartbeat, and prototype action relay.
- Not yet implemented: game-client login/register screens, full client lobby UI, authoritative server simulation, trusted match result calculation, ranked matchmaking/rating updates, friend requests, seasons, rewards, and leaderboard UI.
- The WebSocket action relay is transport only. Do not use it to award Ranked points. A secure ranked mode requires server-authoritative combat simulation and server-calculated results.

## Free-tier caveats
Supabase Free projects can pause after inactivity. Render Free Web Services spin down after 15 minutes without inbound traffic and can take about a minute to wake. This is suitable for testing, not reliable competitive matchmaking. See provider documentation before public launch.

## Connect the game client

After the server is deployed, edit `online-config.js` in the repository and fill in:
- `supabaseUrl`: Supabase Project URL
- `supabaseAnonKey`: Supabase publishable/anon key (safe for browser use with RLS)
- `apiUrl`: the Render service URL, for example `https://legends-arena-server.onrender.com`

Never put `SUPABASE_SERVICE_ROLE_KEY` in `online-config.js` or in any browser file. It belongs only in the Render environment settings.

The Online-Arena panel in the game currently supports account registration/login, public lobby listing, private/public lobby creation, invite-code joining, ready toggles, leaving, and lobby updates. The account and lobby UI needs the configured services above before it can connect.
