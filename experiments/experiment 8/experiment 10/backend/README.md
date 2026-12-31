# BracketBuzz Backend (Phase 2)

Node.js + Express + MongoDB (Mongoose) + JWT + bcrypt REST API for **BracketBuzz — Live Tournament Brackets & Prediction League**.

## Setup Instructions

1. **Install dependencies** (from project root):
   ```bash
   npm install
   ```

2. **Start MongoDB**:
   - Local MongoDB: start `mongod` on `mongodb://127.0.0.1:27017`
   - Or create a free MongoDB Atlas cluster and copy its connection string.

3. **Configure Environment Variables**:
   Copy `backend/.env.example` to `backend/.env` and set real values:
   ```bash
   cp backend/.env.example backend/.env
   ```
   Required variables:
   - `PORT` (default `5000` for standalone backend; unified dev server runs on `3000`)
   - `MONGODB_URI` (e.g., `mongodb://127.0.0.1:27017/bracketbuzz`)
   - `JWT_SECRET` (strong random string, at least 32 characters)
   - `CLIENT_ORIGIN` (default `http://localhost:3000`)

4. **Seed Sample Data** (optional, creates initial Organiser, Scorer, Fan accounts and tournaments):
   ```bash
   npm run seed
   ```
   Default dev passwords (override via `SEED_ORGANISER_PASSWORD`, `SEED_SCORER_PASSWORD`, `SEED_FAN_PASSWORD`):
   - Organiser: `ankit.sharma@abes.ac.in` / `Organiser@123`
   - Scorer: `rohan.verma25@abes.ac.in` / `Scorer@123`
   - Fan: `raj.yadav25@abes.ac.in` / `Fan@12345`

5. **Run the Application**:
   - **Unified Frontend + Backend (recommended for dev & preview):** `npm run dev` (serves React + `/api/*` on `http://localhost:3000`)
   - **Standalone Backend API only:** `npm run server` (runs `backend/server.ts` on `http://localhost:5000`)

## REST API Endpoints

### Health
- `GET /api/health` — Reports API & MongoDB connection state (`200` connected, `503` disconnected)

### Authentication & Users (`/api/auth`)
- `POST /api/auth/register` — Register new student account (always assigns `fan` role server-side)
- `POST /api/auth/login` — Authenticate with email/password, returns JWT + user (never `passwordHash`)
- `POST /api/auth/logout` — Authenticated logout acknowledgment
- `GET /api/auth/me` — Current authenticated user profile
- `PATCH /api/auth/me` — Update current user's profile fields (role cannot be self-changed)
- `GET /api/auth/users` — Organiser-only list of users
- `PATCH /api/auth/users/:id/role` — Organiser-only role update (`organiser` | `scorer` | `fan`)

### Tournaments (`/api/tournaments`)
- `GET /api/tournaments` — List tournaments (`sport`, `status`, `format`, `search` query filters)
- `GET /api/tournaments/:id` — Tournament details with teams and matches
- `POST /api/tournaments` — Create tournament (**Organiser** only)
- `PATCH /api/tournaments/:id` — Update tournament (**Owning Organiser** only)
- `DELETE /api/tournaments/:id` — Delete tournament & linked data (**Owning Organiser** only)

### Teams (`/api/teams`)
- `GET /api/teams` — List teams (`tournamentId`, `status`, `search` filters)
- `GET /api/teams/:id` — Team details
- `POST /api/teams` — Register a new team (**Authenticated**; organiser entries auto-approved, others `pending`)
- `PATCH /api/teams/:id/status` — Approve/reject team (**Organiser** only)
- `POST /api/teams/:id/withdraw` — Withdraw team & apply walkover (**Organiser** or **Team Captain**)

### Matches (`/api/matches`)
- `GET /api/matches` — List matches (`tournamentId`, `status`, `sport` filters)
- `GET /api/matches/:id` — Match details
- `POST /api/matches` — Create match fixture (**Organiser** only)
- `PATCH /api/matches/:id/score` — Update live score / mark live (**Scorer** or **Organiser**)
- `POST /api/matches/:id/complete` — Finalize winner, advance bracket, settle predictions (**Scorer** or **Organiser**)
- `POST /api/matches/:id/walkover` — Record walkover & advance opponent (**Scorer** or **Organiser**)

### Predictions, Leaderboard & Statistics
- `POST /api/predictions` — Place/update prediction for an `upcoming` match (**Authenticated**; locked once live)
- `GET /api/predictions/me` — Current user's prediction history and summary
- `GET /api/predictions/leaderboard` — Public fan leaderboard (MongoDB aggregation)
- `GET /api/leaderboard` — Alias for fan leaderboard
- `GET /api/stats` — Tournament, match, category, and team form statistics (MongoDB aggregation)
