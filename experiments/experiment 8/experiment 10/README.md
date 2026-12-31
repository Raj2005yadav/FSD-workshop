# BracketBuzz — Live Tournament Brackets & Prediction League

Full-stack campus tournament management, live scoring, GraphQL analytics, and points-based fan prediction platform built for **Sports and Esports** (ABES Engineering College FSD Mini Project).

> **Fair Play Notice:** The Prediction League is strictly points-based for fan engagement. There is no real money, wagering, or monetary prize system.

---

## Features Overview

- **Role-Based Access Control (RBAC):** Server-verified JWT authentication with `organiser`, `scorer`, and `fan` roles stored in MongoDB. Passwords are hashed with `bcryptjs`. One-time initial organiser bootstrap locks automatically after first claim.
- **Tournament & Team Workflow:** Organisers create/edit tournaments with sport, format (`Knockout` or `Round-Robin`), registration dates, match durations, break times, and rules. Teams register with validated captain and player rosters; duplicate names are rejected and only **approved** teams enter brackets.
- **Server-Side Bracket Engine:**
  - **Single-Elimination Knockout:** Balanced seeded bracket (`nextPowerOfTwo`), explicit bye pass-throughs for top seeds (no fake played bye matches), exactly `n - 1` playable fixtures, automatic winner advancement on confirmation.
  - **Round-Robin (Circle Method):** Generates every pairing once (`n*(n-1)/2`), zero self-matches, zero duplicate pairings, max 1 match per team per round, and proper odd-team bye handling.
- **Schedule Guard & Withdrawal Safety:** Detects overlapping team slots (blocking `409 Conflict`) and venue clashes (warning). Team withdrawals preserve completed match history and apply explicit walkovers only to unfinalized matches.
- **Live Scoreboard via Socket.io:** Real-time score updates, automatic match lock broadcasts, bracket refreshes, and live viewer presence counts across connected sessions — with MongoDB remaining the single source of truth.
- **Secure Prediction League & Leaderboard:** Server-enforced kickoff deadline lock, duplicate rejection (`409`), pick updates strictly before kickoff, hidden pre-match vote splits, idempotent point settlement, safe organiser result corrections (`PATCH /api/matches/:id/correct`), and MongoDB-aggregated leaderboard rankings with `1, 2, 2, 4` shared tie handling.
- **Apollo GraphQL API (`/graphql`):** Strongly typed read API for tournament details, standings, team form, match history, leaderboard, statistics, and Hall of Fame records — with query depth limiting (`<= 6`), clamped list limits, and protected user/admin queries.
- **Containerization & Deployment Ready:** Multi-stage `Dockerfile`, `Dockerfile.frontend` + `nginx.conf`, `docker-compose.yml` (`mongodb` + `backend` + `frontend`), and `render.yaml` Blueprint.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Recharts, Lucide Icons |
| Backend | Node.js, Express 4, TypeScript (`tsx`), Zod validation, Helmet, CORS |
| Real-time | Socket.io (`socket.io` / `socket.io-client`) |
| GraphQL | Apollo Server v5 (`@apollo/server`, `@as-integrations/express4`), `graphql` |
| Database | MongoDB + Mongoose (Atlas or self-hosted container) |
| Auth & Security | JWT (`jsonwebtoken`), `bcryptjs`, in-memory client token storage |
| Deployment | Docker, Docker Compose, Nginx, Render Blueprint |

---

## Architecture & Folder Structure

```text
├── server.ts                       # Unified HTTP server (Express + REST + GraphQL + Socket.io + Vite/SPA)
├── Dockerfile                      # Multi-stage Node.js image (standalone or backend service)
├── Dockerfile.frontend             # Vite build served by Nginx reverse proxy
├── nginx.conf                      # Proxies /api, /graphql, and /socket.io WebSocket upgrades
├── docker-compose.yml              # 3-service stack: mongodb + backend + frontend
├── render.yaml                     # Render deployment Blueprint
├── backend/
│   ├── app.ts                      # Express middleware (Helmet, CORS allowlist, JSON limits, REST router)
│   ├── server.ts                   # Standalone backend entry point (used by Docker backend service)
│   ├── config/
│   │   ├── db.ts                   # Mongoose connection manager & status helper
│   │   └── env.ts                  # Environment variables & safe JWT secret handling
│   ├── models/
│   │   ├── User.ts                 # Accounts, roles, hashed passwords (select: false)
│   │   ├── Tournament.ts           # Metadata, dates, format, rules, byes, champion ref
│   │   ├── Team.ts                 # Roster, captain, status, W/L/D stats, recentForm
│   │   ├── Match.ts                # Bracket links, scores, schedule, status, resultVersion
│   │   └── Prediction.ts           # Unique (fan, match) picks, outcome, points, settlementVersion
│   ├── services/
│   │   ├── bracketService.ts       # Knockout, Round-Robin, standings, advancement, result correction
│   │   ├── scheduleGuard.ts        # Team & venue time-overlap conflict detection
│   │   ├── predictionService.ts    # Deadline validator, idempotent settlement, leaderboard aggregation
│   │   └── statsService.ts         # Shared MongoDB stats & Hall of Fame aggregations
│   ├── graphql/
│   │   ├── schema.ts               # Apollo GraphQL SDL type definitions
│   │   ├── resolvers.ts            # Resolvers reusing Mongoose models & backend services
│   │   └── index.ts                # Apollo Server setup, depth limit rule, JWT context
│   ├── realtime/
│   │   └── socketServer.ts         # Socket.io server, auth handshake, rooms, safe emitters
│   ├── controllers/ & routes/      # REST API handlers + Zod request validation
│   ├── middleware/                 # JWT authenticate, RBAC authorize, requireDb, error handler
│   └── tests/
│       ├── phase3.test.ts          # Bracket, bye, round-robin, schedule guard, match transition tests
│       ├── phase4.test.ts          # Prediction, settlement, tie-rank, auth, 2-client Socket.io tests
│       └── phase5.test.ts          # GraphQL, depth limit, RBAC, privacy & Docker config tests
└── src/
    ├── context/AppContext.tsx      # Auth, REST sync, Socket.io lifecycle & reconnect recovery
    ├── services/
    │   ├── api.ts                  # REST + GraphQL fetch client (in-memory JWT only)
    │   └── socket.ts               # Socket.io client wrapper
    ├── components/                 # BracketTree, MatchCard, StatCard, StatusBadge, Modals, Layout
    └── pages/                      # 16 routes (Home, Scoreboard, Bracket, Predictions, Leaderboard, Stats, Hall of Fame, Dashboards)
```

---

## Local Installation & Run

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   ```bash
   cp .env.example .env
   ```
   Set `MONGODB_URI` (local MongoDB or MongoDB Atlas URI) and a strong `JWT_SECRET` (32+ random characters).
3. **Start in development mode (port 3000):**
   ```bash
   npm run dev
   ```
   This starts Express (`/api/*`), Apollo GraphQL (`/graphql`), Socket.io (`/socket.io`), and Vite frontend on `http://localhost:3000`.
4. **Optional standalone backend (port 5000):**
   ```bash
   npm run server
   ```
5. **Production build & start:**
   ```bash
   npm run build
   npm start
   ```

---

## Database Schema Overview (MongoDB / Mongoose)

| Collection | Key Fields | Important Indexes / Rules |
| --- | --- | --- |
| `users` | `name`, `email`, `passwordHash` (`select: false`), `role`, `rollNo`, `branch`, `section`, `favoriteSport` | Unique `email`; index on `role`, `rollNo` |
| `tournaments` | `code`, `name`, `sport`, `category`, `format`, `status`, `registrationStartDate`, `registrationEndDate`, `startDate`, `endDate`, `matchDurationMinutes`, `breakMinutes`, `venue`, `maxTeams`, `rules`, `organiser`, `championTeam`, `bracketGenerated`, `bracketSize`, `totalRounds`, `byes` | Unique `code`; date range validation hook |
| `teams` | `name`, `shortName`, `tournament`, `sport`, `department`, `captain`, `captainName`, `captainRollNo`, `players[]`, `status`, `seed`, `wins`, `losses`, `draws`, `recentForm[]` | Unique `(tournament, name)`; roster size 1–20 |
| `matches` | `code`, `tournament`, `sport`, `round`, `roundNumber`, `bracketSlot`, `nextMatch`, `nextMatchSide`, `teamA`, `teamB`, `scheduledStart`, `durationMinutes`, `venue`, `status`, `winner`, `predictionPoints`, `resultVersion`, `correctionReason` | Unique `(tournament, code)`; self-match blocked in `pre('validate')` |
| `predictions` | `fan`, `match`, `tournament`, `selectedWinner`, `selectedWinnerName`, `outcome`, `points`, `settledWinner`, `settledAt`, `settlementVersion` | Unique `(fan, match)` prevents duplicate picks |

---

## REST API Documentation

All endpoints are prefixed with `/api`. Protected routes require `Authorization: Bearer <JWT>`.

### Health & Auth
| Method | Endpoint | Auth / Role | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Server & MongoDB readiness status (`200` connected, `503` degraded) |
| `GET` | `/api/auth/bootstrap-status` | Public | Check if initial organiser exists |
| `POST` | `/api/auth/bootstrap-organiser` | Public (one-time) | Claim first organiser account (locks once claimed) |
| `POST` | `/api/auth/register` | Public | Register a new `fan` account |
| `POST` | `/api/auth/login` | Public | Authenticate and receive JWT |
| `POST` | `/api/auth/logout` | Authenticated | Sign out |
| `GET` / `PATCH` | `/api/auth/me` | Authenticated | View / update own profile |
| `GET` | `/api/auth/users` | `organiser` | List users (without `passwordHash`) |
| `PATCH` | `/api/auth/users/:id/role` | `organiser` | Change a user's role |

### Tournaments & Teams
| Method | Endpoint | Auth / Role | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/tournaments` | Public | List tournaments |
| `GET` | `/api/tournaments/:id` | Public | Get tournament details |
| `GET` | `/api/tournaments/:id/standings` | Public | Round-robin standings & bye assignments |
| `POST` | `/api/tournaments` | `organiser` | Create tournament |
| `PATCH` | `/api/tournaments/:id` | `organiser` | Edit tournament metadata/status |
| `DELETE` | `/api/tournaments/:id` | `organiser` | Delete tournament |
| `POST` | `/api/tournaments/:id/generate-bracket` | `organiser` | Generate Knockout or Round-Robin fixtures |
| `GET` | `/api/teams` | Public | List registered teams |
| `GET` | `/api/teams/:id` | Public | Get team details |
| `POST` | `/api/teams` | Authenticated | Register team with roster validation |
| `PATCH` | `/api/teams/:id/status` | `organiser` | Approve, reject, or reset team |
| `POST` | `/api/teams/:id/withdraw` | Authenticated (owner/organiser) | Withdraw team safely (preserves completed history) |

### Matches, Scoring & Predictions
| Method | Endpoint | Auth / Role | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/matches` | Public | List matches (`?tournamentId`, `?status`, `?sport`) |
| `GET` | `/api/matches/:id` | Public | Get match details |
| `POST` | `/api/matches/check-conflicts` | `organiser` / `scorer` | Run Schedule Guard overlap check |
| `POST` | `/api/matches` | `organiser` | Create single fixture with conflict guard |
| `PATCH` | `/api/matches/:id` | `organiser` | Reschedule upcoming match with conflict guard |
| `PATCH` | `/api/matches/:id/score` | `scorer` / `organiser` | Update live score & emit Socket.io update |
| `POST` | `/api/matches/:id/complete` | `scorer` / `organiser` | Confirm winner, advance bracket, settle predictions |
| `POST` | `/api/matches/:id/walkover` | `scorer` / `organiser` | Record walkover & advance opponent |
| `PATCH` | `/api/matches/:id/correct` | `organiser` | Safely correct completed result & recalculate points |
| `POST` | `/api/predictions` | Authenticated | Create prediction before kickoff (`409` on duplicate) |
| `PATCH` | `/api/predictions/:id` | Authenticated (owner) | Update existing pick strictly before kickoff |
| `GET` | `/api/predictions/match/:matchId/summary` | Public | Pre-match count only; aggregate split after lock |
| `GET` | `/api/predictions/me` | Authenticated | Own prediction history, accuracy & streak |
| `GET` | `/api/predictions/leaderboard` | Public | MongoDB-aggregated leaderboard + `rankingRule` |
| `GET` | `/api/stats` | Public | Aggregate campus stats (shared service with GraphQL) |

---

## GraphQL API Examples (`/graphql`)

Endpoint: `POST /graphql` (optional header: `Authorization: Bearer <JWT>`). Maximum query depth is enforced at `6`, and list limits are clamped server-side. Introspection is disabled in production (`NODE_ENV=production`).

**1. Tournament details, standings & matches:**
```graphql
query TournamentOverview($id: ID!) {
  tournament(id: $id) {
    name
    sport
    format
    status
    bracketSize
    totalRounds
    byes { name seed targetMatchCode }
    standings { name played wins draws losses diff points }
    matches(limit: 50) {
      code
      round
      status
      teamA { name score }
      teamB { name score }
    }
  }
}
```

**2. Stats & Hall of Fame:**
```graphql
query AnalyticsAndLegacy {
  stats(topTeamsLimit: 10) {
    totalTournaments
    totalTeams
    totalMatches
    predictions { totalPicks correctPicks avgAccuracy }
    matchesBySport { sport completed active }
    teamForm { name wins losses draws winRate recentForm }
  }
  hallOfFame(limit: 10) {
    champions { tournamentName year sport championTeam runnerUpTeam finalScore }
    records { title holder sport value year }
  }
}
```

**3. Fan Leaderboard:**
```graphql
query TopFans {
  leaderboard(limit: 20) {
    rankingRule
    count
    entries { rank isTied name branch section points correctPicks settledPicks accuracy streak }
  }
}
```

**4. Protected query (requires JWT):**
```graphql
query MyPicks {
  myPredictions(limit: 20) {
    matchId
    selectedWinnerName
    outcome
    points
  }
}
```

**Quick `curl` test:**
```bash
curl -X POST http://localhost:3000/graphql \
  -H "Content-Type: application/json" \
  -d '{"query":"{ health { status database service } stats { totalMatches totalTeams } }"}'
```

---

## Socket.io Event Documentation

Path: `/socket.io` (same port as HTTP server). Optional JWT passed via `auth: { token }`. Invalid tokens are rejected on handshake.

- **Rooms:**
  - `scoreboard` — all connected viewers (read-only live updates).
  - `tournament:<id>` — scoped tournament updates via `subscribe:tournament` / `unsubscribe:tournament`.
  - `user:<id>` — private authenticated room for personal prediction alerts.
- **Server → Client Events:**
  - `connection:ready` — `{ authenticated, role, connectedAt, viewerCount }` (no emails/hashes/secrets).
  - `presence:count` — `{ viewerCount }`.
  - `match:score_updated` — `{ tournamentId, match, updatedAt }`.
  - `match:locked` — `{ matchId, code, tournamentId, status, lockedAt }`.
  - `match:result_confirmed` — `{ tournamentId, match, nextMatch, tournamentStatus, championTeamId, corrected, reason, updatedAt }`.
  - `bracket:updated` — `{ tournamentId, matchCount, byeCount, reason, updatedAt }`.
  - `leaderboard:updated` — `{ updatedAt, reason }`.
  - `prediction:settled` *(private `user:<id>` room only)* — `{ predictionId, matchId, matchCode, outcome, points, corrected, updatedAt }`.
- **Blocked Client → Server Writes:** Any client emitting `score:update`, `match:update`, `match:complete`, `match:correct`, `bracket:generate`, or `prediction:settle` receives `error:unauthorized`. All writes must go through authenticated REST endpoints backed by MongoDB.

---

## Testing Instructions

Run automated verification suites against the running server (default `http://127.0.0.1:3000`):

```bash
# TypeScript check + production build
npm run lint
npm run build

# Phase 3: Knockout, Round-Robin, Byes, Schedule Guard, Match Transitions
npx tsx backend/tests/phase3.test.ts

# Phase 4: Prediction Locking, Idempotent Settlement, Ties, Auth & 2-Client Socket.io
npx tsx backend/tests/phase4.test.ts

# Phase 5: GraphQL Queries, Depth Limits, Auth/Privacy & Docker Config Checks
npx tsx backend/tests/phase5.test.ts
```

---

## Docker Setup

```bash
# 1. Create .env with a strong JWT_SECRET
cp .env.example .env

# 2. Build and start MongoDB + Backend + Frontend (Nginx)
docker compose up --build -d

# 3. Check container health
docker compose ps
```

- **Frontend (Nginx):** `http://localhost:3000` (proxies `/api`, `/graphql`, and WebSocket `/socket.io` to `http://backend:5000`).
- **Backend (Express + Apollo + Socket.io):** internal service `backend:5000`, connects to `mongodb://mongodb:27017/bracketbuzz`.
- **MongoDB:** persistent named volume `mongo_data` survives container restarts.

To stop cleanly without deleting database data: `docker compose down`.

---

## Deployment Preparation (Render + MongoDB Atlas)

A ready-to-use `render.yaml` Blueprint is included in the repository root.

1. **Managed MongoDB (MongoDB Atlas):**
   - Create an M0/free cluster, create a database user, allow network access for your Render service (or `0.0.0.0/0` with strong credentials), and copy the SRV connection string (`mongodb+srv://...`).
   - Enable automated backups in Atlas (M2+ / snapshots or scheduled `mongodump`).
2. **Deploy on Render:**
   - Connect the repository and select **Blueprint** (auto-reads `render.yaml`) or create a **Web Service**:
     - **Build Command:** `npm install && npm run build`
     - **Start Command:** `npm start`
     - **Health Check Path:** `/api/health`
3. **Required Production Environment Variables:**
   - `NODE_ENV=production`
   - `PORT=3000` (or Render's injected `PORT`)
   - `MONGODB_URI=<your MongoDB Atlas SRV URI>`
   - `JWT_SECRET=<strong random 32+ char string>` (auto-generated by `render.yaml`)
   - `JWT_EXPIRES_IN=7d`
   - `CLIENT_ORIGIN=<your deployed HTTPS frontend URL>`
4. **CORS & WebSockets:**
   - Outside development, only origins in `CLIENT_ORIGIN` (and `.run.app`) are allowed by both Express CORS and Socket.io.
   - Render natively supports WebSocket upgrades (`wss://`) on the same port as HTTPS, so `/socket.io` works automatically when served from the same domain.
5. **First Run After Deploy:**
   - Open your deployed URL → go to **Login** → claim the one-time initial **Organiser** account (it locks permanently after first use).

---

## Beginner-Friendly Guide for College Viva

- **How Knockout Brackets & Byes work:** We find the next power of 2 (`bracketSize = nextPowerOfTwo(n)`). For example, 5 teams need a size-8 bracket, giving `8 - 5 = 3` byes. Using balanced seeding (`buildSeededSlotOrder`), top seeds get paired against virtual bye slots and advance directly into Round 2 — so there are **never** fake "played" bye matches, and any `n`-team knockout has **exactly `n - 1` real matches**.
- **How Round-Robin works (Circle Method):** We list teams in a circle (adding one dummy `null` slot if `n` is odd). In each round we pair opposite teams (`i` with `m - 1 - i`), then keep index `0` fixed and rotate the remaining teams clockwise. After `m - 1` rounds, every pair plays **exactly once** (`n * (n - 1) / 2` games), no team plays itself, and no team plays twice in the same round.
- **How Schedule Guard works:** Two matches `[startA, endA)` and `[startB, endB)` overlap when `startA < endB && startB < endA`. If the same team overlaps, saving is blocked (`409`); if only the venue overlaps, a warning is returned.
- **How JWT + RBAC protect the app:** On login, the backend verifies the `bcrypt` password hash and signs a JWT. Protected routes run `authenticate` (verifies signature + loads the real role from MongoDB) and `authorize('organiser')` (checks permissions). The browser keeps the JWT only in JS memory, never in `localStorage`.
- **Why Socket.io does NOT replace MongoDB:** Socket.io is only a fast delivery pipe. When a scorer saves a score, Express validates and writes it to MongoDB **first**, then broadcasts the confirmed result. If a client disconnects and reconnects, it automatically re-fetches authoritative data from MongoDB.
- **How Predictions avoid cheating & double points:** Deadlines are enforced on the server clock (`now < scheduledStart && status === 'upcoming'`). Pre-match vote splits stay hidden. When a match is finalized, settlement compares the previous `outcome`, `points`, and `settledWinner` — so re-running settlement changes zero rows and never awards points twice.
- **How Tie-Breaking works on the Leaderboard:** MongoDB `$group` + `$lookup` aggregates each fan's points and settled accuracy. `rankLeaderboardEntries` assigns standard competition ranks (`1, 2, 2, 4`): Points → Correct Picks → Accuracy %, with exact ties sharing the same `T-#` rank.
- **Why add GraphQL alongside REST?** REST handles mutations, uploads, and role-checked workflows cleanly, while Apollo GraphQL lets dashboards (like Stats and Hall of Fame) fetch exact nested fields in one request using the exact same MongoDB models and reusable services.

---

## Known Limitations

- Initial deployment on Render/MongoDB Atlas requires supplying your own production `MONGODB_URI`, `JWT_SECRET`, and `CLIENT_ORIGIN` (no live cloud deployment was executed automatically).
- `docker` / `docker compose` CLI is not installed in the sandbox environment, so container image builds were validated by configuration checks rather than `docker compose up`.
- Live end-to-end mutations (registering test accounts, creating tournaments, settling picks) were intentionally not run against your live MongoDB Atlas database to avoid polluting production records; pure algorithms, live read/auth APIs, GraphQL queries, and two-client Socket.io behavior were executed and verified directly.
- Pre-existing Hall of Fame fallback archive arrays remain in `src/data/mockData.ts` strictly for read-only preview when MongoDB is disconnected; when connected, all Hall of Fame data comes live from MongoDB via GraphQL.
