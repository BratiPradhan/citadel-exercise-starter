# Citadel Health: Patient Intake Chat Assistant

A hospital chat triage assistant: a webhook-driven backend, a phone-style chat simulator, and a
front-desk console, sharing one Express + SQLite backend.

## Demo

<p align="center">
  <video src="https://github.com/user-attachments/assets/cf926d29-63db-4059-83b5-47befde608ae" width="600" autoplay loop muted></video>
</p>


## Running it

```bash
npm install
npm run dev
```

- Web app: http://localhost:5173 (Simulator and Console, linked from the top nav)
- API: http://localhost:3000

```bash
npm test         # vitest — unit tests for the triage logic + end-to-end tests for all 9 acceptance scenarios
npm run typecheck # both workspaces, strict TypeScript
```

The database file is created at `server/data/app.db` on first boot; `server/src/schema.sql` is
applied idempotently on every start.

## Where things are

| Path                 | What it holds                                                                      |
| :------------------- | :--------------------------------------------------------------------------------- |
| `seed/`              | Triage data: symptom synonyms, red-flag rules, routing rules                       |
| `server/src/triage/` | The triage engine: pure, DB-free logic (extraction, rules, the flow state machine) |
| `server/src/routes/` | The webhook endpoint and the conversation/console API                              |
| `server/test/`       | Unit tests for the triage engine + end-to-end tests for acceptance scenarios 1–9   |
| `web/src/pages/`     | The Simulator (patient-facing chat) and Console (front-desk) screens               |

## Design notes

See [DESIGN.md](DESIGN.md) for an overview of the project — the key backend, frontend, and
triage-rule decisions, and a flow chart of how a message moves through the system.







