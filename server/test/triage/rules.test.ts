import { describe, expect, test } from 'vitest';
import { conditionsMet, findRedFlag, routeDepartment } from '../../src/triage/rules.js';
import { redFlags, routing } from '../../src/seed.js';

describe('conditionsMet', () => {
  test('an absent `all` is vacuously true', () => {
    expect(conditionsMet({ any: ['a'] }, new Set(['a']), null)).toBe(true);
  });

  test('an absent `any` is vacuously true (R2 has no `all`, only `any`)', () => {
    expect(conditionsMet({ any: ['face_droop', 'arm_weakness'] }, new Set(['arm_weakness']), null)).toBe(true);
  });

  test('an absent `severity` is vacuously true', () => {
    expect(conditionsMet({ all: ['chest_pain'] }, new Set(['chest_pain']), null)).toBe(true);
  });

  test('a present `all` requires every tag', () => {
    expect(conditionsMet({ all: ['a', 'b'] }, new Set(['a']), null)).toBe(false);
    expect(conditionsMet({ all: ['a', 'b'] }, new Set(['a', 'b']), null)).toBe(true);
  });

  test('a present `any` requires at least one tag', () => {
    expect(conditionsMet({ any: ['a', 'b'] }, new Set(['c']), null)).toBe(false);
    expect(conditionsMet({ any: ['a', 'b'] }, new Set(['b']), null)).toBe(true);
  });

  test('a present `severity` requires a known, matching severity (R3/R10 shape)', () => {
    expect(conditionsMet({ severity: ['severe'] }, new Set(), null)).toBe(false);
    expect(conditionsMet({ severity: ['severe'] }, new Set(), 'mild')).toBe(false);
    expect(conditionsMet({ severity: ['severe'] }, new Set(), 'severe')).toBe(true);
  });
});

describe('findRedFlag against the real seed', () => {
  test('R1 fires on chest_pain + any of its companions', () => {
    expect(findRedFlag(new Set(['chest_pain', 'sweating']), null, redFlags)?.ruleId).toBe('R1');
  });

  test('R1 does not fire on chest_pain alone', () => {
    expect(findRedFlag(new Set(['chest_pain']), null, redFlags)).toBeNull();
  });

  test('R2 fires on arm_weakness alone (no `all` required)', () => {
    expect(findRedFlag(new Set(['arm_weakness']), null, redFlags)?.ruleId).toBe('R2');
  });

  test('R3 requires both breathlessness and severe severity', () => {
    expect(findRedFlag(new Set(['breathlessness']), 'mild', redFlags)).toBeNull();
    expect(findRedFlag(new Set(['breathlessness']), 'severe', redFlags)?.ruleId).toBe('R3');
  });

  test('R5 fires on pregnancy plus bleeding', () => {
    expect(findRedFlag(new Set(['pregnancy', 'bleeding']), null, redFlags)?.ruleId).toBe('R5');
  });

  test('R10 requires sudden_headache and severe severity', () => {
    expect(findRedFlag(new Set(['sudden_headache']), 'moderate', redFlags)).toBeNull();
    expect(findRedFlag(new Set(['sudden_headache']), 'severe', redFlags)?.ruleId).toBe('R10');
  });

  test('no red flag on an empty tag set', () => {
    expect(findRedFlag(new Set(), 'severe', redFlags)).toBeNull();
  });
});

describe('routeDepartment against the real seed', () => {
  test('age override wins over a matching symptom rule (scenario 4)', () => {
    const result = routeDepartment(new Set(['fever']), 'child', routing);
    expect(result.department).toBe('Paediatrics');
  });

  test('first matching rule wins (scenario 3)', () => {
    expect(routeDepartment(new Set(['rash', 'itching']), 'adult', routing).department).toBe('Dermatology');
  });

  test('falls back when no rule matches', () => {
    // radiating_pain_arm_jaw is red-flag-only; it appears in no routing.json rule.
    expect(routeDepartment(new Set(['radiating_pain_arm_jaw']), 'adult', routing).department).toBe(routing.fallback);
  });
});
