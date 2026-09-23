import type { RedFlagsFile, RoutingFile, SymptomsFile } from '../seed.js';
import { escalatedMessage, parseAgeGroup, parseSeverity, questionMessage, repromptMessage, routedMessage } from './dialogue.js';
import { extractTags } from './extraction.js';
import { findRedFlag, routeDepartment } from './rules.js';
import type { ConversationSnapshot, Decision, InboundSignal } from './types.js';

export interface SeedData {
  symptoms: SymptomsFile;
  redFlags: RedFlagsFile;
  routing: RoutingFile;
}

/**
 * The one function that owns all triage/flow logic. Pure: no DB, no I/O — just a snapshot and one
 * inbound signal in, a Decision out.
 *
 * Red-flag detection runs on every call, after any new answer has been folded into the working
 * state but before a routing outcome is computed. That ordering is what makes two cases work
 * without special-casing them:
 *   - a message that completes a red flag on its own (e.g. tapping "Severe" when `breathlessness`
 *     was already noted fires R3 immediately, before any routing decision is made), and
 *   - a `routed` conversation being upgraded to `escalated` by a later message (scenario 8) —
 *     `routed` is deliberately not a terminal status; only `escalated` is.
 */
export function decide(snapshot: ConversationSnapshot, signal: InboundSignal, seed: SeedData): Decision {
  const newTags = signal.kind === 'text' && signal.text !== null ? extractTags(signal.text, seed.symptoms) : [];
  const tags = [...new Set([...snapshot.symptomTags, ...newTags])].sort();
  const tagSet = new Set(tags);

  if (snapshot.status === 'escalated') {
    // The pipeline never actually reaches here (it stops before calling decide()), but decide()
    // stays total and silent for this status regardless.
    return {
      tags,
      addedTags: newTags,
      ageGroup: snapshot.ageGroup,
      severity: snapshot.severity,
      nextStatus: 'escalated',
      nextStep: snapshot.step,
      outbound: [],
    };
  }

  let ageGroup = snapshot.ageGroup;
  let severity = snapshot.severity;
  let step = snapshot.step;
  let unresolvedAnswer = false;

  if (snapshot.status === 'in_progress') {
    if (step === 'symptom') {
      step = 'age';
    } else if (step === 'age') {
      const parsed = parseAgeGroup(signal);
      if (parsed === null) unresolvedAnswer = true;
      else {
        ageGroup = parsed;
        step = 'severity';
      }
    } else if (step === 'severity') {
      const parsed = parseSeverity(signal);
      if (parsed === null) unresolvedAnswer = true;
      else {
        severity = parsed;
        step = 'done';
      }
    }
  }

  const redFlag = findRedFlag(tagSet, severity, seed.redFlags);
  if (redFlag !== null) {
    return {
      tags,
      addedTags: newTags,
      ageGroup,
      severity,
      nextStatus: 'escalated',
      nextStep: step,
      redFlag,
      outbound: [escalatedMessage()],
    };
  }

  if (snapshot.status === 'routed') {
    // Already concluded and nothing new to escalate on — no reply.
    return { tags, addedTags: newTags, ageGroup, severity, nextStatus: 'routed', nextStep: step, outbound: [] };
  }

  if (unresolvedAnswer) {
    return {
      tags,
      addedTags: newTags,
      ageGroup,
      severity,
      nextStatus: 'in_progress',
      nextStep: snapshot.step,
      outbound: [repromptMessage(snapshot.step)],
    };
  }

  if (step === 'done') {
    if (ageGroup === null) throw new Error('Invariant violated: reached the "done" step without an age group.');
    const routing = routeDepartment(tagSet, ageGroup, seed.routing);
    return {
      tags,
      addedTags: newTags,
      ageGroup,
      severity,
      nextStatus: 'routed',
      nextStep: 'done',
      routing,
      outbound: [routedMessage(routing.department)],
    };
  }

  return {
    tags,
    addedTags: newTags,
    ageGroup,
    severity,
    nextStatus: 'in_progress',
    nextStep: step,
    outbound: [questionMessage(step)],
  };
}
