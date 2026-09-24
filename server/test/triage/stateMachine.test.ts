import { describe, expect, test } from 'vitest';
import { redFlags, routing, symptoms } from '../../src/seed.js';
import { decide } from '../../src/triage/stateMachine.js';
import type { ConversationSnapshot, InboundSignal } from '../../src/triage/types.js';

const seed = { symptoms, redFlags, routing };

const freshSnapshot: ConversationSnapshot = {
  status: 'in_progress',
  step: 'symptom',
  symptomTags: [],
  ageGroup: null,
  severity: null,
};

function text(body: string): InboundSignal {
  return { kind: 'text', text: body, buttonId: null };
}

function button(id: string, title: string): InboundSignal {
  return { kind: 'button_reply', text: title, buttonId: id };
}

describe('decide', () => {
  test('a red flag on the very first message escalates immediately, skipping the remaining questions', () => {
    const decision = decide(freshSnapshot, text('chest pain and sweating for the last hour'), seed);
    expect(decision.nextStatus).toBe('escalated');
    expect(decision.redFlag?.ruleId).toBe('R1');
  });

  test('a normal first message advances to the age question', () => {
    const decision = decide(freshSnapshot, text('itchy rash on my arm'), seed);
    expect(decision.nextStatus).toBe('in_progress');
    expect(decision.nextStep).toBe('age');
    expect(decision.outbound[0]?.buttons).toHaveLength(3);
  });

  test('an unrecognized free-text answer at the age step re-prompts instead of guessing', () => {
    const snapshot: ConversationSnapshot = { ...freshSnapshot, status: 'in_progress', step: 'age', symptomTags: ['rash'] };
    const decision = decide(snapshot, text('not sure'), seed);
    expect(decision.nextStep).toBe('age');
    expect(decision.outbound[0]?.body).toMatch(/didn't quite catch that/i);
  });

  test('a re-prompted message still runs symptom extraction and red-flag checks', () => {
    const snapshot: ConversationSnapshot = { ...freshSnapshot, status: 'in_progress', step: 'age', symptomTags: [] };
    const decision = decide(snapshot, text('not sure, but my chest hurts'), seed);
    expect(decision.tags).toContain('chest_pain');
    expect(decision.nextStep).toBe('age');
  });

  test('completing all three answers with no red flag routes to a department', () => {
    let snapshot = applyForward(decide(freshSnapshot, text('fever for 3 days'), seed));
    snapshot = applyForward(decide(snapshot, button('age_adult', 'Adult (14 to 64)'), seed));
    const final = decide(snapshot, button('severity_mild', 'Mild'), seed);
    expect(final.nextStatus).toBe('routed');
    expect(final.routing?.department).toBe('General Medicine');
  });

  test('a red flag completed by the severity answer fires on that same message, before routing', () => {
    let snapshot = applyForward(decide(freshSnapshot, text('I feel breathless'), seed));
    snapshot = applyForward(decide(snapshot, button('age_adult', 'Adult (14 to 64)'), seed));
    const final = decide(snapshot, button('severity_severe', 'Severe'), seed);
    expect(final.nextStatus).toBe('escalated');
    expect(final.redFlag?.ruleId).toBe('R3');
  });

  test('scenario 8: a routed conversation is upgraded to escalated by a later message', () => {
    let snapshot = applyForward(decide(freshSnapshot, text('mild headache'), seed));
    snapshot = applyForward(decide(snapshot, button('age_adult', 'Adult (14 to 64)'), seed));
    const routed = decide(snapshot, button('severity_severe', 'Severe'), seed);
    expect(routed.nextStatus).toBe('routed'); // reached its last question normally, per the scenario's own wording

    snapshot = applyForward(routed);
    const escalated = decide(snapshot, text('my left arm has gone numb'), seed);
    expect(escalated.nextStatus).toBe('escalated');
    expect(escalated.redFlag?.ruleId).toBe('R2');
  });

  test('once escalated, the assistant never replies again', () => {
    const snapshot: ConversationSnapshot = { status: 'escalated', step: 'done', symptomTags: ['chest_pain'], ageGroup: null, severity: null };
    const decision = decide(snapshot, text('ok what should I do'), seed);
    expect(decision.outbound).toEqual([]);
    expect(decision.nextStatus).toBe('escalated');
  });
});

function applyForward(decision: ReturnType<typeof decide>): ConversationSnapshot {
  return {
    status: decision.nextStatus,
    step: decision.nextStep,
    symptomTags: decision.tags,
    ageGroup: decision.ageGroup,
    severity: decision.severity,
  };
}
