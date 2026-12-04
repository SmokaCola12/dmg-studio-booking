# DMG Studio: working notes for Claude

Band rehearsal studio booking site (Philippines, time zone Asia/Manila). Vite + React in `frontend/`, Express + SQLite (better-sqlite3) in `backend/`, tests in `tests/` (`npm test`, Node's built-in runner). Read `README.md` for features and `docs/API.md` for endpoints before guessing.

## Rules the owner has set
- Reply in Taglish; the owner writes Tagalog.
- Small edits (a default, a copy line, a one-file fix): do them directly, no subagents. Subagents each start cold and cost more.
- The owner decides when to commit and push. Do not commit or push unless asked. Stage files by name; `.env.example` has local changes that are not part of other work.
- `develop` is the main branch. Direct push to it is fine when the owner says so.
- Never read or print `.env`. Never touch `data/studio.db`.
- Ask before downloading or installing anything big.

## Booking rules (live in `backend/lib/scheduling.js`)
- Settings defaults are in `backend/db.js` (`DEFAULT_SETTINGS`): lead time 0 hours, minimum 2 hours, maximum 6, cleaning buffer 30 minutes, hours 10 to 22.
- Changing a default does NOT change a studio that already saved that setting. The live value is in Admin → Settings; tell the owner to change it there too.
- Start times are on the :00 and :30 grid. The earliest slot today is now plus lead time, rounded up to the grid.
- A booking must end by closing time; its cleaning gap may run past closing. Blocks have no cleaning gap.
- No double booking, including the cleaning gap and concurrent requests.

## Setup gotcha
`npm install` needs a C++ compiler on Windows: `better-sqlite3` 13 has no prebuilt binary for Node 22 or 24 here, so it falls back to node-gyp and fails without Visual Studio Build Tools ("Desktop development with C++"). Until those are installed, most tests cannot run. Say so rather than reporting a pass.

## Which agent, and when
Only for real features or bugs, in this order: `project-planner` (plan) → `backend-engineer` and/or `frontend-engineer`, with `web-designer` for look and feel → `code-reviewer` → `qa-engineer` → `technical-writer` (README, CHANGELOG, `docs/API.md`) → `github-specialist` (branch, PR).
- Models: opus for planner, reviewer and backend (booking and payment mistakes are expensive); sonnet for everything else.
- `integrations-engineer` (SMS, PayMongo) and `devops-engineer` (hosting) stay dormant until the owner asks. Move `integrations-engineer` to opus when it works on payments.
- Every change adds a line under Unreleased in `CHANGELOG.md`; endpoint changes update `docs/API.md`.
