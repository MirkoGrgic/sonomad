// @vitest-environment jsdom
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import { register, signIn } from '../../api/account.ts';
import { ApiError } from '../../api/request.ts';
import { createQueryClient } from '../../app/queryClient.ts';
import type { Player } from '../player/createPlayer.ts';
import { AccountView } from './AccountView.tsx';

vi.mock('../../api/account.ts');

const empty = { track: null, status: 'empty', position: 0, duration: 0, volume: 1 };
const player = { subscribe: () => () => {}, getState: () => empty } as unknown as Player;

function show(kind: 'sign-in' | 'register', state: unknown = null) {
  const client = createQueryClient();
  const onBack = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[{ pathname: `/${kind}`, state }]}>
        <AccountView kind={kind} artist={{ name: 'Azra' }} player={player} onBack={onBack} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { client, onBack };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

test('messages appear under the fields after submitting and disappear with an edit', async () => {
  show('register');
  expect(screen.getByText(/cannot be recovered/)).toBeTruthy();
  await userEvent.type(screen.getByLabelText('E-mail'), 'ana');
  expect(screen.queryByText('Enter a valid e-mail address.')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Register' }));
  expect(screen.getByText('Enter a name.')).toBeTruthy();
  expect(screen.getByText('Use at least 8 characters.')).toBeTruthy();
  expect(register).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(screen.getByLabelText('Display name'));

  await userEvent.type(screen.getByLabelText('E-mail'), '@example.test');
  expect(screen.queryByText('Enter a valid e-mail address.')).toBeNull();
  await userEvent.type(screen.getByLabelText('Display name'), 'Ana');
  await userEvent.type(screen.getByLabelText(/^Password/), 'long enough');
  const taken = 'This e-mail address already has an account.';
  vi.mocked(register).mockRejectedValue(new ApiError('EMAIL_TAKEN', taken, { email: taken }));
  await userEvent.click(screen.getByRole('button', { name: 'Register' }));
  expect(await screen.findByText(taken)).toBeTruthy();
  expect(screen.getByLabelText('E-mail').getAttribute('aria-invalid')).toBe('true');
});

test('signing in says which artist will be saved and stores the user', async () => {
  const { client, onBack } = show('sign-in', { save: { id: 7, name: 'Azra' } });
  expect(screen.getByText('Sign in to save Azra.')).toBeTruthy();
  await userEvent.type(screen.getByLabelText('E-mail'), 'ana@example.test');
  await userEvent.type(screen.getByLabelText('Password'), 'wrong');
  vi.mocked(signIn).mockRejectedValueOnce(
    new ApiError('BAD_CREDENTIALS', 'E-mail or password is not correct.'),
  );
  await userEvent.keyboard('{Enter}');
  expect(await screen.findByText('E-mail or password is not correct.')).toBeTruthy();

  const user = { id: 1, email: 'x', displayName: 'Ana', avatarKey: 'oud', role: 'user' } as const;
  vi.mocked(signIn).mockResolvedValue({ user });
  await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await waitFor(() => expect(client.getQueryData(['me'])).toEqual({ user }));
  await userEvent.click(screen.getByRole('button', { name: 'Back to Azra' }));
  expect(onBack).toHaveBeenCalledOnce();
});
