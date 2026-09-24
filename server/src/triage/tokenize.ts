// \p{M} (combining marks) matters here: Devanagari/Bengali vowel signs and virama are marks, not
// letters, so without them a word like "बुखार" would fragment at every vowel sign.
const WORD_PATTERN = /[\p{L}\p{M}\p{N}]+/gu;

/** Lowercased runs of Unicode letters/marks/digits. Not ASCII `\b` — that would break on Devanagari/Bengali script. */
export function tokenize(text: string): string[] {
  return text.toLowerCase().match(WORD_PATTERN) ?? [];
}

// Splits on sentence punctuation and the standalone words "and"/"but", so negation stays scoped
// to the clause it appears in (e.g. "not feeling well but coughing" must still tag `cough`).
const CLAUSE_DELIMITER = /[,.;!?]+|(?<![\p{L}\p{M}\p{N}])(?:and|but)(?![\p{L}\p{M}\p{N}])/giu;

export function splitClauses(text: string): string[] {
  return text
    .split(CLAUSE_DELIMITER)
    .map((clause) => clause.trim())
    .filter((clause) => clause.length > 0);
}
