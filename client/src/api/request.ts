import { type ErrorCode, errorResponseSchema } from '@sonomad/shared';
import type { z } from 'zod';

export class ApiError extends Error {
  override name = 'ApiError';
  /** `NO_CONNECTION` means that the server did not answer. */
  readonly code: ErrorCode | 'NO_CONNECTION';
  readonly fields: Record<string, string>;

  constructor(
    code: ErrorCode | 'NO_CONNECTION',
    message: string,
    fields: Record<string, string> = {},
  ) {
    super(message);
    this.code = code;
    this.fields = fields;
  }
}

/** Calls the API, checks the response with `schema` and throws `ApiError` on failure. */
export async function request<T>(
  schema: z.ZodType<T>,
  path: string,
  init?: RequestInit,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ApiError('NO_CONNECTION', 'The server did not answer.');
  }

  const body: unknown = await response.json().catch(() => undefined);
  if (response.ok) return schema.parse(body);

  const failure = errorResponseSchema.safeParse(body);
  if (failure.success) {
    const { code, message, fields } = failure.data.error;
    throw new ApiError(code, message, fields);
  }
  // The Vite proxy answers with an empty 5xx response when the server is not running.
  throw new ApiError('NO_CONNECTION', 'The server did not answer.');
}

/** The options of a request that changes something. */
export const json = (
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  body: object = {},
  signal?: AbortSignal,
): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
  ...(signal ? { signal } : {}),
});

/** A sentence for the user. */
export function messageOf(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Try again.';
  if (error.code === 'NO_CONNECTION') {
    return 'The server is not answering. Check that it is running and try again.';
  }
  return error.message;
}
