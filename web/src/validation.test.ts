import { describe, expect, test } from 'vitest';
import { validatePhone } from './validation.js';

describe('validatePhone', () => {
  test('accepts exactly 10 digits', () => {
    expect(validatePhone('9876543210')).toBeNull();
  });

  test('rejects empty input', () => {
    expect(validatePhone('')).toBe('Phone number is required.');
  });

  test('rejects fewer than 10 digits', () => {
    expect(validatePhone('12345')).toBe('Phone number must be exactly 10 digits.');
  });

  test('rejects more than 10 digits', () => {
    expect(validatePhone('123456789012')).toBe('Phone number must be exactly 10 digits.');
  });

  test('rejects non-digit characters', () => {
    expect(validatePhone('98765abcde')).toBe('Phone number must contain digits only.');
  });
});
