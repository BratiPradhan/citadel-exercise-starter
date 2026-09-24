import type { AgeGroup, InboundSignal, OutboundMessage, Severity, Step } from './types.js';

interface ButtonOption<T> {
  id: string;
  label: string;
  value: T;
}

export const AGE_BUTTONS: ButtonOption<AgeGroup>[] = [
  { id: 'age_child', label: 'Child (under 14)', value: 'child' },
  { id: 'age_adult', label: 'Adult (14 to 64)', value: 'adult' },
  { id: 'age_senior', label: 'Senior (65+)', value: 'senior' },
];

export const SEVERITY_BUTTONS: ButtonOption<Severity>[] = [
  { id: 'severity_mild', label: 'Mild', value: 'mild' },
  { id: 'severity_moderate', label: 'Moderate', value: 'moderate' },
  { id: 'severity_severe', label: 'Severe', value: 'severe' },
];

// Platform limits: at most 3 buttons per message, titles of at most 20 characters.
for (const group of [AGE_BUTTONS, SEVERITY_BUTTONS]) {
  if (group.length > 3) throw new Error('A message may offer at most 3 buttons.');
  for (const button of group) {
    if (button.label.length > 20) throw new Error(`Button label "${button.label}" exceeds 20 characters.`);
  }
}

const AGE_KEYWORDS: { value: AgeGroup; words: string[] }[] = [
  { value: 'child', words: ['child', 'kid', 'toddler', 'infant', 'baby', 'son', 'daughter', 'minor'] },
  { value: 'senior', words: ['senior', 'elderly', 'grandmother', 'grandfather', 'grandma', 'grandpa'] },
  { value: 'adult', words: ['adult', 'myself'] },
];

const SEVERITY_KEYWORDS: { value: Severity; words: string[] }[] = [
  { value: 'severe', words: ['severe', 'unbearable', 'worst', 'extreme', 'terrible', 'excruciating'] },
  { value: 'moderate', words: ['moderate', 'medium'] },
  { value: 'mild', words: ['mild', 'slight', 'minor', 'fine', 'okay'] },
];

function containsWholeWord(text: string, word: string): boolean {
  return new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${word}(?![\\p{L}\\p{M}\\p{N}])`, 'u').test(text);
}

export function parseAgeGroup(signal: InboundSignal): AgeGroup | null {
  if (signal.kind === 'button_reply') {
    return AGE_BUTTONS.find((button) => button.id === signal.buttonId)?.value ?? null;
  }

  const text = (signal.text ?? '').toLowerCase();
  for (const { value, words } of AGE_KEYWORDS) {
    if (words.some((word) => containsWholeWord(text, word))) return value;
  }

  const age = text.match(/\d{1,3}/)?.[0];
  if (age !== undefined) {
    const years = Number(age);
    if (years < 14) return 'child';
    if (years < 65) return 'adult';
    return 'senior';
  }

  return null;
}

export function parseSeverity(signal: InboundSignal): Severity | null {
  if (signal.kind === 'button_reply') {
    return SEVERITY_BUTTONS.find((button) => button.id === signal.buttonId)?.value ?? null;
  }

  const text = (signal.text ?? '').toLowerCase();
  for (const { value, words } of SEVERITY_KEYWORDS) {
    if (words.some((word) => containsWholeWord(text, word))) return value;
  }

  return null;
}

export function questionMessage(step: 'symptom' | 'age' | 'severity'): OutboundMessage {
  switch (step) {
    case 'symptom':
      return { body: 'Hello, this is Citadel Health. Please describe your main health problem in your own words.' };
    case 'age':
      return { body: 'Who is this appointment for?', buttons: AGE_BUTTONS.map(({ id, label }) => ({ id, label })) };
    case 'severity':
      return { body: 'How bad is it right now?', buttons: SEVERITY_BUTTONS.map(({ id, label }) => ({ id, label })) };
  }
}

export function repromptMessage(step: Step): OutboundMessage {
  if (step === 'done') throw new Error('There is no question to re-ask at the "done" step.');
  const question = questionMessage(step);
  return { ...question, body: `Sorry, I didn't quite catch that. ${question.body}` };
}

export function routedMessage(department: string): OutboundMessage {
  return {
    body: `Thank you. We recommend our ${department} department. A member of our team will contact you shortly to confirm a time.`,
  };
}

export function escalatedMessage(): OutboundMessage {
  return {
    body: "Based on what you've described, please go to the nearest emergency department or call 112 now. A member of our team has been alerted.",
  };
}
