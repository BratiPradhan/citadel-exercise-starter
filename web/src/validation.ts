import { z } from 'zod';

export const phoneSchema = z
  .string()
  .trim()
  .min(1, 'Phone number is required.')
  .regex(/^\d+$/, 'Phone number must contain digits only.')
  .length(10, 'Phone number must be exactly 10 digits.');

/** Returns the first validation problem, or null if the phone number is valid. */
export function validatePhone(value: string): string | null {
  const result = phoneSchema.safeParse(value);
  return result.success ? null : (result.error.issues[0]?.message ?? 'Invalid phone number.');
}
