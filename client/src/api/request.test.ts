import { afterEach, expect, test, vi } from 'vitest';
import { z } from 'zod';
import { request } from './request.ts';

const schema = z.object({ value: z.number() });

function answer(response: () => Promise<Response>) {
  vi.stubGlobal('fetch', vi.fn(response));
}

afterEach(() => vi.unstubAllGlobals());

test('returns the checked body', async () => {
  answer(() => Promise.resolve(Response.json({ value: 1 })));
  await expect(request(schema, '/x')).resolves.toEqual({ value: 1 });
  expect(fetch).toHaveBeenCalledWith('/api/x', undefined);
});

test('rejects a body that does not match the schema', async () => {
  answer(() => Promise.resolve(Response.json({ value: 'one' })));
  await expect(request(schema, '/x')).rejects.toThrow(z.ZodError);
});

test('passes on the code and the fields of an API error', async () => {
  const error = { code: 'VALIDATION_ERROR', message: 'Wrong', fields: { email: 'Missing' } };
  answer(() => Promise.resolve(Response.json({ error }, { status: 400 })));
  await expect(request(schema, '/x')).rejects.toMatchObject({ name: 'ApiError', ...error });
});

test.each([
  ['the network fails', () => Promise.reject(new TypeError('Failed to fetch'))],
  ['the proxy answers without a body', () => Promise.resolve(new Response(null, { status: 502 }))],
])('reports a missing connection when %s', async (_name, response) => {
  answer(response);
  await expect(request(schema, '/x')).rejects.toMatchObject({ code: 'NO_CONNECTION' });
});

test('keeps an aborted request recognisable', async () => {
  answer(() => Promise.reject(new DOMException('Aborted', 'AbortError')));
  await expect(request(schema, '/x')).rejects.toMatchObject({ name: 'AbortError' });
});
