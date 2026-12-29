import { newChallengeSchema } from '@sonomad/shared';
import { useNavigate } from 'react-router';
import { addChallenge } from '../../api/admin.ts';
import { EditForm } from '../../components/EditForm.tsx';
import { TextField } from '../../components/TextField.tsx';
import { useRefresh } from './adminQueries.ts';
import { ArtworkFields, RuleFields } from './challengeFields.tsx';
import { BackLink, PageTitle } from './PageTitle.tsx';

export function AddChallengePage() {
  const navigate = useNavigate();
  const refresh = useRefresh();
  return (
    <>
      <BackLink to="/admin/challenges">Back to challenges</BackLink>
      <PageTitle>Add challenge</PageTitle>
      <EditForm
        schema={newChallengeSchema}
        action="Add challenge"
        isWide
        onCancel={() => void navigate('/admin/challenges')}
        onSubmit={async (challenge) => {
          await navigate(`/admin/challenges/${await addChallenge(challenge)}`, { replace: true });
          await refresh();
        }}
        fields={(field) => (
          <>
            <TextField label="Title" autoFocus autoComplete="off" {...field('title')} />
            <TextField
              label="Description, for example: 5 countries"
              autoComplete="off"
              {...field('description')}
            />
            <RuleFields field={field} />
            <ArtworkFields field={field} />
          </>
        )}
      />
    </>
  );
}
