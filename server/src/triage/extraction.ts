import type { SymptomsFile } from '../seed.js';
import { splitClauses, tokenize } from './tokenize.js';

interface CompiledPhrase {
  tag: string;
  tokens: string[];
}

interface CompiledSymptoms {
  /** Longest phrases first; doesn't change correctness (tags are a set) but keeps matching predictable. */
  phrases: CompiledPhrase[];
  negationTokens: Set<string>;
}

const cache = new WeakMap<SymptomsFile, CompiledSymptoms>();

function compile(symptoms: SymptomsFile): CompiledSymptoms {
  const phrases: CompiledPhrase[] = [];
  for (const [tag, synonyms] of Object.entries(symptoms.tags)) {
    for (const synonym of synonyms) {
      const tokens = tokenize(synonym);
      if (tokens.length > 0) phrases.push({ tag, tokens });
    }
  }
  phrases.sort((a, b) => b.tokens.length - a.tokens.length);

  return {
    phrases,
    negationTokens: new Set(symptoms.negation_words.flatMap((word) => tokenize(word))),
  };
}

function compiledSymptoms(symptoms: SymptomsFile): CompiledSymptoms {
  let entry = cache.get(symptoms);
  if (entry === undefined) {
    entry = compile(symptoms);
    cache.set(symptoms, entry);
  }
  return entry;
}

function matchesAt(clauseTokens: string[], start: number, phraseTokens: string[]): boolean {
  if (start + phraseTokens.length > clauseTokens.length) return false;
  return phraseTokens.every((token, offset) => clauseTokens[start + offset] === token);
}

/**
 * Extracts symptom tags from free text: whole-phrase matching (never substrings), with negation
 * scoped to the clause the phrase appears in and checked strictly *before* the phrase's own start
 * — so a phrase that itself contains a negation word (e.g. `unwell`'s synonym "not feeling well")
 * never negates itself.
 */
export function extractTags(text: string, symptoms: SymptomsFile): string[] {
  const { phrases, negationTokens } = compiledSymptoms(symptoms);
  const found = new Set<string>();

  for (const clause of splitClauses(text)) {
    const clauseTokens = tokenize(clause);

    for (const { tag, tokens: phraseTokens } of phrases) {
      if (found.has(tag)) continue;

      for (let start = 0; start <= clauseTokens.length - phraseTokens.length; start++) {
        if (!matchesAt(clauseTokens, start, phraseTokens)) continue;

        const negated = clauseTokens.slice(0, start).some((token) => negationTokens.has(token));
        if (!negated) found.add(tag);
        break;
      }
    }
  }

  return [...found].sort();
}
