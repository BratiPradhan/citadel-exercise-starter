import type { RedFlagsFile, RoutingFile } from '../seed.js';
import type { AgeGroup, RedFlagMatch, RoutingDecision, Severity } from './types.js';

interface Conditions {
  all?: string[];
  any?: string[];
  severity?: string[];
}

/**
 * The one function every red-flag and routing rule is evaluated with. An absent `all`/`any`/
 * `severity` key is vacuously true (a rule with no `all` doesn't require any tags; a rule with no
 * `severity` doesn't care about severity) — get this backwards and rules like R2 (any-only, no
 * `all`) or R3/R10 (severity-gated) would silently never fire.
 */
export function conditionsMet(cond: Conditions, tags: ReadonlySet<string>, severity: Severity | null): boolean {
  const allOk = (cond.all ?? []).every((tag) => tags.has(tag));
  const anyOk = cond.any === undefined || cond.any.length === 0 || cond.any.some((tag) => tags.has(tag));
  const severityOk =
    cond.severity === undefined ||
    cond.severity.length === 0 ||
    (severity !== null && cond.severity.includes(severity));
  return allOk && anyOk && severityOk;
}

function matchedTagsFor(cond: Conditions, tags: ReadonlySet<string>): string[] {
  const matched = new Set<string>();
  for (const tag of cond.all ?? []) if (tags.has(tag)) matched.add(tag);
  for (const tag of cond.any ?? []) if (tags.has(tag)) matched.add(tag);
  return [...matched];
}

/** First matching rule wins — red_flags.json's order is its priority order. */
export function findRedFlag(tags: ReadonlySet<string>, severity: Severity | null, redFlags: RedFlagsFile): RedFlagMatch | null {
  for (const rule of redFlags.rules) {
    if (conditionsMet(rule, tags, severity)) {
      return { ruleId: rule.id, name: rule.name, matchedTags: matchedTagsFor(rule, tags) };
    }
  }
  return null;
}

/** Age overrides are checked first, unconditionally — a child always routes to Paediatrics. */
export function routeDepartment(tags: ReadonlySet<string>, ageGroup: AgeGroup, routing: RoutingFile): RoutingDecision {
  const override = routing.age_overrides[ageGroup];
  if (override !== undefined) {
    return { department: override, reason: `Age group "${ageGroup}" is routed to ${override} regardless of symptoms.` };
  }

  for (const rule of routing.rules) {
    if (conditionsMet(rule, tags, null)) {
      const matched = matchedTagsFor(rule, tags);
      return { department: rule.department, reason: `Matched symptom(s): ${matched.join(', ')}.` };
    }
  }

  return { department: routing.fallback, reason: 'No routing rule matched; used the fallback department.' };
}
