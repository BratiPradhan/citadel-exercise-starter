# Citadel Health Developer Exercise: Starter Code

Starter code for the Citadel Health developer exercise. It gives you a running,
empty project so you can spend your time on the exercise itself.

## Prerequisites

Node 22 or 24. The `.nvmrc` pins 22.

## Setup

```bash
npm install
npm run dev
```

- Web app: http://localhost:5173
- API: http://localhost:3000

## Where Things Are

| Path | What it holds |
| :-- | :-- |
| `seed/` | The triage data: symptoms, red flags and routing |
| `server/` | The Express API, the SQLite database and the seed loader |
| `web/` | The Vite and React front end |

The database file is created at `server/data/app.db` on first boot, and
`server/src/schema.sql` is applied each time the server starts.

## Scripts

| Script | What it does |
| :-- | :-- |
| `npm run dev` | Runs the API and the web app together |
| `npm test` | Runs the Vitest suite |
| `npm run typecheck` | Type-checks both workspaces |

`npm run dev:server` and `npm run dev:web` run either side on its own.

## Notes

This code arrives as a zip, so run `git init` and commit as you go.

You may replace any part of this scaffold, including the framework, the database
and the build tooling.

The exercise document is the single source of truth for what to build. This
README only covers running the code.
