import { type CurrentUser, registerSchema, signInSchema } from '@sonomad/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import { register, signIn } from '../../api/account.ts';
import { Button } from '../../components/Button.tsx';
import { TextField } from '../../components/TextField.tsx';
import { useForm } from '../../lib/useForm.ts';
import type { Player } from '../player/createPlayer.ts';
import { CoveredArtist } from '../sidebar/CoveredArtist.tsx';
import { savingArtist } from './signInState.ts';
import { userKey } from './useUser.ts';

interface AccountViewProps {
  kind: 'sign-in' | 'register';
  /** The artist that is covered by the form. */
  artist: { name: string } | null;
  player: Player;
  onBack: () => void;
}

/** The forms in the sidebar. What follows after signing in is decided by the page. */
export function AccountView({ kind, artist, player, onBack }: AccountViewProps) {
  const state: unknown = useLocation().state;
  const saving = savingArtist(state);
  const isNew = kind === 'register';
  return (
    <>
      {artist && <CoveredArtist name={artist.name} player={player} onBack={onBack} />}
      <h2 className="font-display text-title leading-none font-extrabold">
        {isNew ? 'Register' : 'Sign in'}
      </h2>
      {saving && (
        <p className="mt-2 wrap-anywhere">
          {isNew ? 'Register' : 'Sign in'} to save {saving.name}.
        </p>
      )}
      {isNew ? <RegisterForm /> : <SignInForm />}
      <p className="mt-4">
        {isNew ? 'Already have an account?' : 'No account yet?'}{' '}
        <Link
          to={isNew ? '/sign-in' : '/register'}
          state={state}
          replace
          className="font-semibold underline underline-offset-4 hover:no-underline"
        >
          {isNew ? 'Sign in' : 'Register'}
        </Link>
      </p>
    </>
  );
}

function useSignedIn() {
  const client = useQueryClient();
  return (current: CurrentUser) => client.setQueryData(userKey, current);
}

function SignInForm() {
  const signedIn = useSignedIn();
  const form = useForm(signInSchema, async (values) => signedIn(await signIn(values)));
  return (
    <form noValidate className="mt-5 flex flex-col gap-4" onSubmit={(e) => void form.onSubmit(e)}>
      <TextField
        label="E-mail"
        type="email"
        autoComplete="email"
        autoFocus
        {...form.field('email')}
      />
      <TextField
        label="Password"
        type="password"
        autoComplete="current-password"
        {...form.field('password')}
      />
      <Submit label="Sign in" message={form.message} isPending={form.isPending} />
    </form>
  );
}

function RegisterForm() {
  const signedIn = useSignedIn();
  const form = useForm(registerSchema, async (values) => signedIn(await register(values)));
  return (
    <form noValidate className="mt-5 flex flex-col gap-4" onSubmit={(e) => void form.onSubmit(e)}>
      <TextField
        label="Display name"
        autoComplete="nickname"
        autoFocus
        {...form.field('displayName')}
      />
      <TextField label="E-mail" type="email" autoComplete="email" {...form.field('email')} />
      <TextField
        label="Password, at least 8 characters"
        type="password"
        autoComplete="new-password"
        {...form.field('password')}
      />
      <p>Remember your password. Sonomad sends no e-mails, so it cannot be recovered.</p>
      <Submit label="Register" message={form.message} isPending={form.isPending} />
    </form>
  );
}

function Submit(props: { label: string; message: string; isPending: boolean }) {
  return (
    <>
      <p role="alert" className="font-semibold empty:hidden">
        {props.message}
      </p>
      <Button
        type="submit"
        face="var(--color-text-on-region)"
        ink="var(--region)"
        className="min-h-11 self-start px-4 py-2 font-semibold"
        aria-disabled={props.isPending}
      >
        {props.label}
      </Button>
    </>
  );
}
