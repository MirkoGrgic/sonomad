import {
  accountDeletionSchema,
  displayNameChangeSchema,
  emailChangeSchema,
  passwordChangeSchema,
  type User,
} from '@sonomad/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { changePassword, changeUser, clearHistory, deleteAccount, signOut } from '../../api/account.ts';
import { messageOf } from '../../api/request.ts';
import { ConfirmAction } from '../../components/ConfirmAction.tsx';
import { EditForm } from '../../components/EditForm.tsx';
import { EditRow } from '../../components/EditRow.tsx';
import { TextField } from '../../components/TextField.tsx';
import { useReturnFocus } from '../../lib/useReturnFocus.ts';
import { avatars, avatarUrl } from '../account/avatars.ts';
import { userKey } from '../account/useUser.ts';
import { forgetBadges } from '../badges/newBadges.ts';
import { collectionsKey } from '../collections/useCollections.ts';
import { AvatarPicker } from './AvatarPicker.tsx';

type Part = 'picture' | 'displayName' | 'email' | 'password' | 'history' | 'deletion';

const linkButton = 'min-h-11 cursor-pointer underline underline-offset-4 hover:no-underline';

export function PersonalData({ user, onSignedOut }: { user: User; onSignedOut: () => void }) {
  const client = useQueryClient();
  const [open, setOpen] = useState<Part | null>(null);
  const [notice, setNotice] = useState('');
  const historyButton = useReturnFocus(open === 'history');
  const deletionButton = useReturnFocus(open === 'deletion');
  const edit = (part: Part) => {
    setNotice('');
    setOpen(part);
  };
  const done = (text: string) => {
    setNotice(text);
    setOpen(null);
  };
  const cancel = () => setOpen(null);
  const change = async (values: Parameters<typeof changeUser>[0]) =>
    client.setQueryData(userKey, await changeUser(values));
  const leave = () => {
    onSignedOut();
    client.setQueryData(userKey, { user: null });
    client.removeQueries({ queryKey: collectionsKey });
    forgetBadges(client);
  };
  const signingOut = useMutation({ mutationFn: signOut, onSuccess: leave });
  const avatar = avatars[user.avatarKey];

  return (
    <>
      <div className="flex items-center gap-5 pb-4">
        <img src={avatarUrl(user.avatarKey)} alt="" className="size-24 shrink-0" />
        <div className="min-w-0">
          <h2 className="font-display text-title leading-none font-extrabold wrap-anywhere">
            {user.displayName}
          </h2>
          <p className="mt-1">
            {avatar.name}, {avatar.region}
          </p>
          <button
            type="button"
            aria-expanded={open === 'picture'}
            onClick={() => (open === 'picture' ? cancel() : edit('picture'))}
            className={linkButton}
          >
            {open === 'picture' ? 'Close pictures' : 'Change picture'}
          </button>
        </div>
      </div>
      {open === 'picture' && (
        <AvatarPicker chosen={user.avatarKey} onChoose={(avatarKey) => change({ avatarKey })} />
      )}

      <EditRow
        label="Display name"
        value={user.displayName}
        isEditing={open === 'displayName'}
        onEdit={() => edit('displayName')}
      >
        <EditForm
          schema={displayNameChangeSchema}
          action="Save"
          onCancel={cancel}
          onSubmit={async (values) => {
            await change(values);
            done('Your display name has been changed.');
          }}
          fields={(field) => (
            <TextField
              label="Display name"
              autoComplete="nickname"
              defaultValue={user.displayName}
              autoFocus
              {...field('displayName')}
            />
          )}
        />
      </EditRow>
      <EditRow
        label="E-mail"
        value={user.email}
        isEditing={open === 'email'}
        onEdit={() => edit('email')}
      >
        <EditForm
          schema={emailChangeSchema}
          action="Save"
          onCancel={cancel}
          onSubmit={async (values) => {
            await change(values);
            done('Your e-mail has been changed.');
          }}
          fields={(field) => (
            <>
              <TextField
                label="New e-mail"
                type="email"
                autoComplete="email"
                defaultValue={user.email}
                autoFocus
                {...field('email')}
              />
              <TextField
                label="Your password"
                type="password"
                autoComplete="current-password"
                {...field('password')}
              />
            </>
          )}
        />
      </EditRow>
      <EditRow
        label="Password"
        value="••••••••"
        isEditing={open === 'password'}
        onEdit={() => edit('password')}
      >
        <EditForm
          schema={passwordChangeSchema}
          action="Save"
          onCancel={cancel}
          onSubmit={async (values) => {
            await changePassword(values);
            done('Your password has been changed. Other browsers have been signed out.');
          }}
          fields={(field) => (
            <>
              <TextField
                label="Current password"
                type="password"
                autoComplete="current-password"
                autoFocus
                {...field('currentPassword')}
              />
              <TextField
                label="New password, at least 8 characters"
                type="password"
                autoComplete="new-password"
                {...field('newPassword')}
              />
            </>
          )}
        />
      </EditRow>
      <div className="border-t border-stripe-3">
        {open === 'deletion' ? (
          <div className="py-3">
            <p className="mb-3">
              This deletes your account with its collections and history. It cannot be undone.
            </p>
            <EditForm
              schema={accountDeletionSchema}
              action="Delete account"
              onCancel={cancel}
              onSubmit={async (values) => {
                await deleteAccount(values);
                leave();
              }}
              fields={(field) => (
                <TextField
                  label="Your password"
                  type="password"
                  autoComplete="current-password"
                  autoFocus
                  {...field('password')}
                />
              )}
            />
          </div>
        ) : open === 'history' ? (
          <div className="py-3">
            <ConfirmAction
              question="Clear your discovery history? Artists that you have met can then come again. Your stamps and badges stay. This cannot be undone."
              action="Clear history"
              onCancel={cancel}
              onConfirm={async () => {
                await clearHistory();
                done('Your discovery history has been cleared.');
              }}
            />
          </div>
        ) : (
          <div className="flex flex-wrap justify-between gap-x-4">
            <button type="button" onClick={() => signingOut.mutate()} className={linkButton}>
              Sign out
            </button>
            <button
              ref={historyButton}
              type="button"
              onClick={() => edit('history')}
              className={linkButton}
            >
              Clear discovery history
            </button>
            <button
              ref={deletionButton}
              type="button"
              onClick={() => edit('deletion')}
              className={linkButton}
            >
              Delete account
            </button>
          </div>
        )}
      </div>
      <p role="status" className="font-semibold">
        {notice}
      </p>
      {signingOut.isError && <p role="alert">{messageOf(signingOut.error)}</p>}
    </>
  );
}
