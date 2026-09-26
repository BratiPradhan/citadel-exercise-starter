# Design Notes

## The one decision everything hinges on

Red-flag detection runs on **every** inbound message, not just once at the end of the 3-question
flow — because a patient can complete an emergency mid-flow (tap "Severe" at the last question,
then in a separate message mention arm numbness) and it must still escalate. So `escalated` is the
only terminal status; `routed` is not — a routed conversation can still be upgraded to `escalated`
by a later message. Tags accumulate across the whole conversation, not per message, since a red
flag can depend on info split across two answers.

## Backend

- Kept Express + better-sqlite3 from the starter — already sound, no reason to spend time replacing it.
- Triage logic is pure functions (`tokenize`, `extraction`, `rules`, `dialogue`, `stateMachine`), all DB access isolated to `pipeline.ts`. Lets the safety-critical logic be unit-tested with plain inputs/outputs, no server, no database.
- Idempotency: `messages.id` = the webhook's own `message.id`, `INSERT ... ON CONFLICT DO NOTHING`. Handler is deliberately not `async`, so this check is a true atomicity boundary.
- `symptom_tags` stored as a JSON column, not a join table — one accumulated set per conversation, evaluated by membership, nothing needs normalizing. `decisionReason` is a human-readable string (`"Matched symptom(s): rash, itching."`) so the console can show _why_, per the clinical sign-off requirement.
- Webhook payload parsing isolated in one function (`webhookPayload.ts`) — the wire format is an assumption about a platform we don't control; a real integration only touches this file.

## Triage rules

- `conditionsMet` treats an absent `all`/`any`/`severity` key as vacuously true, not false. Get that backwards and R2 (`any`-only) or R3/R10 (severity-gated) would never fire. One function, reused for red flags and routing.
- Whole-phrase matching, never substrings — text is tokenized into words, a synonym must match as a contiguous run of tokens. That's what keeps "blood pressure" from tagging `bleeding`.
- Negation is scoped to its own clause (split on punctuation and "and"/"but") and checked strictly _before_ the matched phrase's start index — because `unwell`'s own synonym is "not feeling well," and a naive check would have that phrase negate itself.
- Age/severity parsing is a small hardcoded keyword table, not seed data — that's dialogue management, not a clinical rule. An answer that doesn't parse re-prompts, never guesses.
- Age overrides are checked before any tag-based routing rule, unconditionally.

## Frontend

- `ChatThread`/`StatusBadge` are shared between the Simulator and the Console's detail view — one bubble/status implementation, not two.
- Simulator posts the same webhook payload shape a real platform would send — no simulator-only shortcut.
- Polling, not push — the webhook ack never carries the reply (matches how a real platform works), and the spec allows polling with real-time updates as a stretch goal.
- Escalated rows had a real bug I only caught by looking at a screenshot: hover/selection CSS had higher specificity than `.row-escalated` and silently replaced the red highlight. Fixed so both layer instead of overriding.
- Phone validation via a `zod` schema, sending/polling/buttons all gated on validity. Random phone generation only happens on first-ever load; "New conversation" clears the field instead of generating another random one, and is disabled when the field's already invalid.

## Flow chart

```mermaid
flowchart TD
    A["Inbound webhook message"] --> B{"message.id\nalready seen?"}
    B -- yes --> C["Ignore duplicate"]
    B -- no --> D["Store message"]
    D --> E{"status == escalated?"}
    E -- yes --> F["No reply — terminal"]
    E -- no --> G["Extract tags, fold into\naccumulated state"]
    G --> H{"Red flag matches?"}
    H -- yes --> I["Escalate + emergency reply"]
    H -- "no, was routed" --> J["No reply — already concluded"]
    H -- "no, was in_progress" --> K{"Answer parsed?"}
    K -- no --> L["Re-ask same question"]
    K -- "yes, last question" --> M["Route to department"]
    K -- "yes, more questions" --> N["Ask next question"]
```

## The central design decision

The obvious design is a step-based state machine: ask question 1, then 2, then 3, decide
routed-vs-emergency once at the end. **That design fails a required scenario**: a patient taps
"Severe" at the last question, and then — in a _separate_ message — says their arm has gone numb.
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
  flags against the _updated_ state, **before** advancing the step or computing a routing outcome.
  That ordering is what makes "this answer itself completes a red flag" work correctly without
  special-casing it.

`server/src/triage/stateMachine.ts` (`decide()`) is the single function that owns this logic. It's
pure — no database, no I/O — so it's tested directly with plain inputs/outputs
(`server/test/triage/stateMachine.test.ts`), separately from the HTTP-level scenario tests.

## Other decisions worth flagging

- **Idempotency (scenario 7)** comes from reusing the webhook's own `message.id` as the
  `messages` primary key: a replayed id is a no-op insert (`ON CONFLICT DO NOTHING`, checked via
  `.changes`). The webhook handler is deliberately _not_ `async` — `better-sqlite3` is synchronous,
  so keeping the handler synchronous end-to-end makes that check a true atomicity boundary, not
  just an unlikely race.
- **Symptom extraction** (`triage/extraction.ts`) splits text into clauses on punctuation and the
  words "and"/"but", then matches each symptom's synonym as a whole phrase (contiguous tokens),
  never a substring. Negation is scoped to the same clause and checked strictly _before_ the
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
  is routed to Paediatrics regardless of symptoms.") — so a clinician can check _why_ a department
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
