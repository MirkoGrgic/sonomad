import { expect, test, vi } from 'vitest';
import { ProviderError } from '../providers/http.ts';
import { createFailureGuard } from './audio.ts';

const fail = () => Promise.reject(new ProviderError('error 500'));

test('one failing artist is skipped and logged', async () => {
  const log = vi.fn();
  await createFailureGuard(log)({ name: '0' }, fail);
  expect(log).toHaveBeenCalledWith('Skipped "0": error 500');
});

test('the import stops when many artists fail in a row, or for errors of its own', async () => {
  const skip = createFailureGuard(() => {});
  for (let count = 0; count < 24; count += 1) await skip({ name: 'a' }, fail);
  await skip({ name: 'b' }, () => Promise.resolve());
  for (let count = 0; count < 24; count += 1) await skip({ name: 'a' }, fail);
  await expect(skip({ name: 'a' }, fail)).rejects.toThrow('error 500');
  const bug = () => Promise.reject(new TypeError('bug'));
  await expect(createFailureGuard(() => {})({ name: 'a' }, bug)).rejects.toThrow('bug');
});
