import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface SymptomsFile {
  version: string;
  negation_words: string[];
  tags: Record<string, string[]>;
}

export interface RedFlagRule {
  id: string;
  name: string;
  all?: string[];
  any?: string[];
  severity?: string[];
}

export interface RedFlagsFile {
  version: string;
  rules: RedFlagRule[];
}

export interface RoutingRule {
  all?: string[];
  any?: string[];
  department: string;
}

export interface RoutingFile {
  version: string;
  age_overrides: Record<string, string>;
  rules: RoutingRule[];
  fallback: string;
}

const seedDir = resolve(dirname(fileURLToPath(import.meta.url)), '../../seed');

function load<T>(fileName: string): T {
  return JSON.parse(readFileSync(resolve(seedDir, fileName), 'utf8')) as T;
}

export const symptoms = load<SymptomsFile>('symptoms.json');
export const redFlags = load<RedFlagsFile>('red_flags.json');
export const routing = load<RoutingFile>('routing.json');
