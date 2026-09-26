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
- `symptom_tags` stored as a JSON column, not a join table — one accumulated set per conversation, evaluated by membership, nothing needs normalizing. `decisionReason` is a human-readable string (`"Matched symptom(s): rash, itching."`) so the console can show *why*, per the clinical sign-off requirement.
- Webhook payload parsing isolated in one function (`webhookPayload.ts`) — the wire format is an assumption about a platform we don't control; a real integration only touches this file.

## Triage rules

- `conditionsMet` treats an absent `all`/`any`/`severity` key as vacuously true, not false. Get that backwards and R2 (`any`-only) or R3/R10 (severity-gated) would never fire. One function, reused for red flags and routing.
- Whole-phrase matching, never substrings — text is tokenized into words, a synonym must match as a contiguous run of tokens. That's what keeps "blood pressure" from tagging `bleeding`.
- Negation is scoped to its own clause (split on punctuation and "and"/"but") and checked strictly *before* the matched phrase's start index — because `unwell`'s own synonym is "not feeling well," and a naive check would have that phrase negate itself.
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
