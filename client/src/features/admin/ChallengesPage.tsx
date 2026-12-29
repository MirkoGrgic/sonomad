import { type AdminChallenge, challengeRules } from '@sonomad/shared';
import { messageOf } from '../../api/request.ts';
import { sentenceCase } from '../../lib/text.ts';
import { BadgeImage } from '../badges/BadgeImage.tsx';
import { useChallenges } from './adminQueries.ts';
import { DataTable, RowLink } from './DataTable.tsx';
import { PageTitle } from './PageTitle.tsx';

/** For example "Countries of one region: 5, Balkans". */
export function describeRule({ ruleType, amount, region, continent }: AdminChallenge): string {
  const place = region?.name ?? continent;
  return `${challengeRules[ruleType].name}: ${amount.toLocaleString('en')}${place ? `, ${place}` : ''}`;
}

export function ChallengesPage() {
  const { data, error } = useChallenges();
  return (
    <>
      <PageTitle add={['/admin/challenges/new', 'Add challenge']}>Challenges</PageTitle>
      <p className="mb-4 max-w-170">
        Completing a challenge gives a badge. Earlier listening counts for a new challenge from the
        next track that a user hears.
      </p>
      {error && <p role="alert">{messageOf(error)}</p>}
      {data && (
        <DataTable
          label="Challenges"
          rows={data.challenges}
          keyOf={(challenge) => challenge.id}
          picture={(challenge) => (
            <BadgeImage {...challenge} isEarned={challenge.isActive} className="size-12" />
          )}
          columns={[
            {
              name: 'Title',
              cell: ({ id, title }) => <RowLink to={`/admin/challenges/${id}`}>{title}</RowLink>,
            },
            { name: 'Condition', cell: describeRule },
            { name: 'Metal', width: 'w-25', cell: ({ metal }) => sentenceCase(metal) },
            { name: 'Status', width: 'w-25', cell: ({ isActive }) => (isActive ? 'On' : 'Off') },
            {
              name: 'Earned by',
              width: 'w-25',
              cell: ({ earnedCount }) => earnedCount.toLocaleString('en'),
            },
          ]}
        />
      )}
    </>
  );
}
