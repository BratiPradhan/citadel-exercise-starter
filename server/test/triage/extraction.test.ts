import { describe, expect, test } from 'vitest';
import { extractTags } from '../../src/triage/extraction.js';
import { symptoms } from '../../src/seed.js';

describe('extractTags', () => {
  test('matches multi-word phrases as whole phrases', () => {
    expect(extractTags('I have chest pain', symptoms)).toEqual(['chest_pain']);
  });

  test('does not match a synonym as a substring of another word', () => {
    // "blood" alone is deliberately not a synonym for bleeding (it collides with "blood pressure").
    expect(extractTags('my blood pressure is high', symptoms)).toEqual([]);
  });

  test('negation suppresses a tag in the same clause', () => {
    expect(extractTags('no sweating', symptoms)).toEqual([]);
  });

  test('negation is scoped per clause and does not leak across "and"/"but"', () => {
    expect(extractTags('not feeling well but coughing', symptoms)).toEqual(['cough', 'unwell']);
  });

  test('a phrase that itself contains a negation word does not negate itself', () => {
    // `unwell`'s own synonym is "not feeling well" — "not" is part of the idiom, not a negation of it.
    expect(extractTags('I am not feeling well', symptoms)).toEqual(['unwell']);
  });

  test('a later, un-negated mention still adds the tag even if an earlier clause negated it', () => {
    expect(extractTags('no sweating, but I am sweating now', symptoms)).toEqual(['sweating']);
  });

  test('comma-separated negations each apply only within their own clause (scenario 2)', () => {
    expect(extractTags('chest pain, no breathlessness, no sweating', symptoms)).toEqual(['chest_pain']);
  });

  test('"and" splits clauses for extraction (scenario 6)', () => {
    expect(extractTags('I am 7 months pregnant and there is some bleeding', symptoms)).toEqual(['bleeding', 'pregnancy']);
  });

  test('a phrase can appear with unrelated words around it (scenario 8)', () => {
    expect(extractTags('my left arm has gone numb', symptoms)).toEqual(['arm_weakness']);
  });

  test('multiple overlapping tags from one clause are all returned', () => {
    expect(extractTags('itchy rash on my arm', symptoms)).toEqual(['itching', 'rash']);
  });

  test('no false match from an unrelated tag', () => {
    expect(extractTags('I just feel unwell', symptoms)).toEqual(['unwell']);
  });
});
