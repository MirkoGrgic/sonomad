import type { z } from 'zod';
import { AppError } from '../errors.ts';

/** Returns the checked input, or throws an error with a message for every wrong field. */
export function validate<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const fields = Object.fromEntries(
    result.error.issues.map((issue) => [issue.path.join('.'), issue.message]),
  );
  throw new AppError(400, 'VALIDATION_ERROR', 'Some of the values are not valid.', fields);
}
