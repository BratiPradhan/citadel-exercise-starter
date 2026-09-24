# Citadel Health: Patient Intake Chat Assistant

A hospital chat triage assistant: a webhook-driven backend, a phone-style chat simulator, and a
front-desk console, sharing one Express + SQLite backend.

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

| Path | What it holds |
| :-- | :-- |
| `seed/` | Triage data: symptom synonyms, red-flag rules, routing rules |
| `server/src/triage/` | The triage engine: pure, DB-free logic (extraction, rules, the flow state machine) |
| `server/src/routes/` | The webhook endpoint and the conversation/console API |
| `server/test/` | Unit tests for the triage engine + end-to-end tests for acceptance scenarios 1–9 |
| `web/src/pages/` | The Simulator (patient-facing chat) and Console (front-desk) screens |

## The central design decision

The obvious design is a step-based state machine: ask question 1, then 2, then 3, decide
routed-vs-emergency once at the end. **That design fails a required scenario**: a patient taps
"Severe" at the last question, and then — in a *separate* message — says their arm has gone numb.
That must still escalate, even though the flow had already reached, and answered, its last
question.

So red-flag detection is architected as a gate that runs on **every** inbound message,
independent of what step the conversation is on:

- **`escalated` is the only terminal status.** Once set, the assistant never replies again on that
  conversation — messages are still stored and shown in the console, but a human takes over from
  there (per the front-desk's own requirement).
- **`routed` is not terminal.** A routed conversation can still be upgraded to `escalated` if a
  later message reveals a red flag. It never moves any other direction (no re-routing, no
  reopening finished questions).
- **Symptom tags accumulate across the whole conversation**, not per message — a red flag can
  depend on information split across two answers (e.g. "breathless" mentioned at step 1, then
  "Severe" tapped at step 3 together satisfy a rule that needs both).
- Within one message, the pipeline stores the new answer/tags **first**, then re-evaluates red
  flags against the *updated* state, **before** advancing the step or computing a routing outcome.
  That ordering is what makes "this answer itself completes a red flag" work correctly without
  special-casing it.

`server/src/triage/stateMachine.ts` (`decide()`) is the single function that owns this logic. It's
pure — no database, no I/O — so it's tested directly with plain inputs/outputs
(`server/test/triage/stateMachine.test.ts`), separately from the HTTP-level scenario tests.

## Other decisions worth flagging

- **Idempotency (scenario 7)** comes from reusing the webhook's own `message.id` as the
  `messages` primary key: a replayed id is a no-op insert (`ON CONFLICT DO NOTHING`, checked via
  `.changes`). The webhook handler is deliberately *not* `async` — `better-sqlite3` is synchronous,
  so keeping the handler synchronous end-to-end makes that check a true atomicity boundary, not
  just an unlikely race.
- **Symptom extraction** (`triage/extraction.ts`) splits text into clauses on punctuation and the
  words "and"/"but", then matches each symptom's synonym as a whole phrase (contiguous tokens),
  never a substring. Negation is scoped to the same clause and checked strictly *before* the
  phrase's own start index — which matters concretely, because the seed's own `unwell` synonym is
  "not feeling well": a naive negation check would have that phrase negate itself.
- **Rule evaluation** (`triage/rules.ts`) is one function (`conditionsMet`) shared by red flags and
  routing. An absent `all`/`any`/`severity` key is treated as vacuously true — get that backwards
  and a rule like R2 (no `all`, only `any`) would silently never fire. It's covered directly by
  unit tests for each shape, not just incidentally through the acceptance scenarios.
- **Age group and severity free-text parsing** (`triage/dialogue.ts`) use a small hardcoded
  keyword table, not seed data — these are dialogue-management concerns, not clinical rules, so
  they're out of scope for "rules are data." An unrecognized answer re-prompts the same question
  rather than guessing a default.
- **Auditability**: the console's detail view shows the accumulated symptom tags, age/severity,
  and a `decisionReason` string (e.g. "Matched symptom(s): rash, itching." or "Age group \"child\"
  is routed to Paediatrics regardless of symptoms.") — so a clinician can check *why* a department
  or escalation was chosen, per the clinical team's sign-off requirement.
- **One conversation per phone, for this exercise.** A phone number gets exactly one conversation
  row, ever; further messages after it's routed or escalated attach to that same conversation. The
  spec's "one active conversation" wording could imply starting a fresh intake after a prior one
  concludes, but no acceptance scenario requires it, so it's not built — a "start new conversation"
  console action would be the natural next step if needed.
- **The Q1 greeting isn't a stored message.** All nine acceptance scenarios treat the very first
  inbound message from a new phone as the direct answer to "describe your main problem" — there's
  no round-trip where the bot sends the greeting first and waits for a reply. The greeting text is
  shown as static placeholder copy in the simulator's empty state instead.

## Known limitations / what I'd do next

- Extraction requires an exact synonym match from `symptoms.json`. For example, "breathlessness"
  (a plausible way to phrase it) doesn't match the seed's `breathless` synonym for the
  `breathlessness` tag — the seed data is treated as the literal ground truth per "rules are data,"
  rather than adding ad hoc stemming. Worth flagging to the clinical team if the real synonym list
  needs broadening.
- Stretch goals (real-time console updates, Hindi/Bengali text support, an optional LLM extractor)
  are intentionally out of scope for this pass. The tokenizer is already Unicode-aware
  (matches letters, combining marks, and digits, not ASCII `\b`) specifically so Hindi/Bengali
  synonyms in the seed data would work correctly if that were picked up later — it's a small
  remaining step, not a rewrite.
- The console polls; no optimistic UI or websocket push.
