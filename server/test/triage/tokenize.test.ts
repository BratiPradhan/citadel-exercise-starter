import { describe, expect, test } from 'vitest';
import { splitClauses, tokenize } from '../../src/triage/tokenize.js';

describe('tokenize', () => {
  test('lowercases and splits on runs of letters/digits', () => {
    expect(tokenize('Chest Pain and 7 Months')).toEqual(['chest', 'pain', 'and', '7', 'months']);
  });

  test('does not use ASCII \\b, so it will not mis-split non-Latin scripts', () => {
    expect(tokenize('बुखार ज्वर')).toEqual(['बुखार', 'ज्वर']);
  });
});

describe('splitClauses', () => {
  test('splits on commas', () => {
    expect(splitClauses('chest pain, no breathlessness, no sweating')).toEqual(['chest pain', 'no breathlessness', 'no sweating']);
  });

  test('splits on the standalone word "and", not on words containing it', () => {
    expect(splitClauses('7 months pregnant and some bleeding')).toEqual(['7 months pregnant', 'some bleeding']);
    expect(splitClauses('a sandwich and rice')).toEqual(['a sandwich', 'rice']);
  });

  test('splits on "but"', () => {
    expect(splitClauses('not feeling well but coughing')).toEqual(['not feeling well', 'coughing']);
  });

  test('drops empty clauses', () => {
    expect(splitClauses('chest pain,, and')).toEqual(['chest pain']);
  });
});
