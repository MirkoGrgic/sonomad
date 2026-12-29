import {
  type AdminChallenge,
  artworks,
  challengeArtworkSchema,
  type ChallengeChange,
  challengeDescriptionSchema,
  challengeRuleSchema,
  challengeTitleSchema,
} from '@sonomad/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { changeChallenge, deleteChallenge, getChallenge } from '../../api/admin.ts';
import { messageOf } from '../../api/request.ts';
import { ConfirmAction } from '../../components/ConfirmAction.tsx';
import { EditForm } from '../../components/EditForm.tsx';
import { EditRow } from '../../components/EditRow.tsx';
import { LinkButton } from '../../components/LinkButton.tsx';
import { TextField } from '../../components/TextField.tsx';
import { count, sentenceCase } from '../../lib/text.ts';
import { useReturnFocus } from '../../lib/useReturnFocus.ts';
import { BadgeImage } from '../badges/BadgeImage.tsx';
import { useAction, useRefresh } from './adminQueries.ts';
import { ArtworkFields, RuleFields } from './challengeFields.tsx';
import { describeRule } from './ChallengesPage.tsx';
import { BackLink } from './PageTitle.tsx';

export function ChallengePage() {
  const id = Number(useParams().id);
  const { data, error } = useQuery({
    queryKey: ['admin', 'challenge', id],
    queryFn: ({ signal }) => getChallenge(id, signal),
  });
  return (
    <>
      <BackLink to="/admin/challenges">Back to challenges</BackLink>
      {error && <p role="alert">{messageOf(error)}</p>}
      {data && <ChallengeDetails key={data.id} challenge={data} />}
    </>
  );
}

type Part = 'title' | 'description' | 'rule' | 'artwork' | 'deletion';

function ChallengeDetails({ challenge }: { challenge: AdminChallenge }) {
  const { id, title, description, artworkKey, metal, isActive, earnedCount } = challenge;
  const refresh = useRefresh();
  const navigate = useNavigate();
  const { run, error } = useAction();
  const [open, setOpen] = useState<Part | null>(null);
  const deletionButton = useReturnFocus(open === 'deletion');
  const close = () => setOpen(null);
  const save = async (change: ChallengeChange) => {
    await changeChallenge(id, change);
    await refresh();
    close();
  };
  const row = (part: Part) => ({ isEditing: open === part, onEdit: () => setOpen(part) });

  return (
    <div className="max-w-230">
      <header className="mb-8 flex flex-wrap items-start gap-7">
        <BadgeImage {...challenge} isEarned={isActive} className="size-24" />
        <div className="min-w-80 flex-1">
          <h2 className="font-display text-title leading-none font-extrabold wrap-anywhere">
            {title}
          </h2>
          <p className="mt-2">
            {isActive
              ? 'Switched on. Users can complete this challenge.'
              : 'Switched off. Only users who already have the badge see it.'}{' '}
            {count(earnedCount, 'user')} earned the badge.
          </p>
          {open === 'deletion' ? (
            <div className="mt-3">
              <ConfirmAction
                question={`Delete ${title}? This cannot be undone.`}
                action="Delete challenge"
                onCancel={close}
                onConfirm={async () => {
                  await deleteChallenge(id);
                  await navigate('/admin/challenges', { replace: true });
                  await refresh();
                }}
              />
            </div>
          ) : (
            <div className="mt-1 flex flex-wrap gap-x-6">
              <LinkButton
                onClick={() => void run(() => changeChallenge(id, { isActive: !isActive }))}
              >
                {isActive ? 'Switch off' : 'Switch on'}
              </LinkButton>
              {/* A badge that someone has stays. */}
              {earnedCount === 0 && (
                <LinkButton ref={deletionButton} onClick={() => setOpen('deletion')}>
                  Delete
                </LinkButton>
              )}
            </div>
          )}
          <p role="alert" className="empty:hidden">
            {error}
          </p>
        </div>
      </header>

      <EditRow label="Title" value={title} {...row('title')}>
        <EditForm
          schema={challengeTitleSchema}
          action="Save"
          onCancel={close}
          onSubmit={save}
          fields={(field) => (
            <TextField label="Title" defaultValue={title} autoFocus {...field('title')} />
          )}
        />
      </EditRow>
      <EditRow label="Description" value={description} {...row('description')}>
        <EditForm
          schema={challengeDescriptionSchema}
          action="Save"
          onCancel={close}
          onSubmit={save}
          fields={(field) => (
            <TextField
              label="Description"
              defaultValue={description}
              autoFocus
              {...field('description')}
            />
          )}
        />
      </EditRow>
      <EditRow label="Condition" value={describeRule(challenge)} {...row('rule')}>
        <p className="mb-3">Badges that users already have stay. Change the description too.</p>
        <EditForm
          schema={challengeRuleSchema}
          action="Save"
          onCancel={close}
          onSubmit={(rule) => save({ rule })}
          fields={(field) => <RuleFields field={field} challenge={challenge} />}
        />
      </EditRow>
      <EditRow
        label="Drawing"
        value={`${artworks[artworkKey]}, ${sentenceCase(metal)}`}
        {...row('artwork')}
      >
        <EditForm
          schema={challengeArtworkSchema}
          action="Save"
          isWide
          onCancel={close}
          onSubmit={(artwork) => save({ artwork })}
          fields={(field) => <ArtworkFields field={field} challenge={challenge} />}
        />
      </EditRow>
    </div>
  );
}
