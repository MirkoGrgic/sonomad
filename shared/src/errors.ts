import { z } from 'zod';

export const errorCodes = [
  'VALIDATION_ERROR',
  'NOT_SIGNED_IN',
  'BAD_CREDENTIALS',
  'FORBIDDEN',
  'ACCOUNT_DEACTIVATED',
  'NOT_FOUND',
  'NO_MATCH',
  'NO_SIMILAR',
  'EMAIL_TAKEN',
  'NAME_TAKEN',
  'ARTWORK_IN_USE',
  'LISTEN_NOT_COMPLETE',
  'RATE_LIMITED',
  'PROVIDER_ERROR',
  'INTERNAL',
] as const;

export type ErrorCode = (typeof errorCodes)[number];

/** The only error format of the API. `fields` maps a field name to its message. */
export const errorResponseSchema = z.object({
  error: z.object({
    code: z.enum(errorCodes),
    message: z.string(),
    fields: z.record(z.string(), z.string()).optional(),
  }),
});

export type ErrorResponse = z.infer<typeof errorResponseSchema>;
