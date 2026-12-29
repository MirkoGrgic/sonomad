import type { AdminUser, AdminUserChange } from '@sonomad/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { changeUserAccess, getUsers } from '../../api/admin.ts';
import { messageOf } from '../../api/request.ts';
import { ConfirmAction } from '../../components/ConfirmAction.tsx';
import { LinkButton } from '../../components/LinkButton.tsx';
import { avatarUrl } from '../account/avatars.ts';
import { useListAddress, useRefresh } from './adminQueries.ts';
import { DataTable, Pages } from './DataTable.tsx';
import { PageTitle } from './PageTitle.tsx';
import { SearchField } from './SearchField.tsx';

interface Decision {
  question: string;
  action: string;
  change: AdminUserChange;
}

const roleDecision = ({ role, displayName }: AdminUser): Decision =>
  role === 'admin'
    ? {
        question: `Take the administrator role from ${displayName}?`,
        action: 'Remove administrator',
        change: { role: 'user' },
      }
    : {
        question: `Give ${displayName} access to the whole administration?`,
        action: 'Make administrator',
        change: { role: 'admin' },
      };

const accessDecision = ({ isActive, displayName }: AdminUser): Decision =>
  isActive
    ? {
        question: `Deactivate ${displayName}? The user is signed out and cannot sign in.`,
        action: 'Deactivate',
        change: { isActive: false },
      }
    : {
        question: `Let ${displayName} sign in again?`,
        action: 'Activate',
        change: { isActive: true },
      };

export function UsersPage({ userId }: { userId: number }) {
  const { query, page, value, set } = useListAddress(['q']);
  const { data, error } = useQuery({
    queryKey: ['admin', 'users', query],
    queryFn: ({ signal }) => getUsers(query, signal),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageTitle>Users</PageTitle>
      <div className="mb-4">
        <SearchField
          label="Search by name or e-mail"
          value={value('q')}
          onChange={(q) => set('q', q)}
        />
      </div>
      {error && <p role="alert">{messageOf(error)}</p>}
      {data && (
        <>
          <DataTable
            label="Users"
            rows={data.users}
            keyOf={(user) => user.id}
            picture={(user) => <img src={avatarUrl(user.avatarKey)} alt="" className="size-12" />}
            columns={[
              {
                name: 'Name',
                cell: ({ displayName, email }) => (
                  <>
                    <p className="font-semibold">{displayName}</p>
                    <p className="text-small">{email}</p>
                  </>
                ),
              },
              {
                name: 'Role',
                width: 'w-32',
                cell: ({ role }) => (role === 'admin' ? 'Administrator' : 'User'),
              },
              {
                name: 'Access',
                width: 'w-28',
                cell: ({ isActive }) => (isActive ? 'Active' : 'Deactivated'),
              },
              {
                name: 'Actions',
                width: 'w-52 xl:w-2/5',
                cell: (user) =>
                  user.id === userId ? 'This is you.' : <UserActions user={user} />,
              },
            ]}
          />
          <Pages {...data} page={page} onChange={(next) => set('page', next)} />
        </>
      )}
    </>
  );
}

function UserActions({ user }: { user: AdminUser }) {
  const refresh = useRefresh();
  const [decision, setDecision] = useState<Decision | null>(null);
  if (decision) {
    return (
      <ConfirmAction
        question={decision.question}
        action={decision.action}
        onCancel={() => setDecision(null)}
        onConfirm={async () => {
          await changeUserAccess(user.id, decision.change);
          await refresh();
          setDecision(null);
        }}
      />
    );
  }
  return (
    <div className="flex flex-wrap gap-x-6">
      {[roleDecision(user), accessDecision(user)].map((item) => (
        <LinkButton
          key={item.action}
          aria-label={`${item.action}: ${user.displayName}`}
          onClick={() => setDecision(item)}
        >
          {item.action}
        </LinkButton>
      ))}
    </div>
  );
}
