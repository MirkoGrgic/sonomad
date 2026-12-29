import { badgeGroups, challengeRules, type MyBadge } from '@sonomad/shared';
import { useQuery } from '@tanstack/react-query';
import { getMyBadges } from '../../api/account.ts';
import { messageOf } from '../../api/request.ts';
import { formatDate, sentenceCase } from '../../lib/text.ts';
import { BadgeImage } from '../badges/BadgeImage.tsx';
import { badgesKey } from '../badges/newBadges.ts';

export function BadgesTab() {
  const { data, error } = useQuery({
    queryKey: badgesKey,
    queryFn: ({ signal }) => getMyBadges(signal),
  });
  if (error) return <p role="alert">{messageOf(error)}</p>;
  if (!data) return null;
  const { badges } = data;
  return (
    <>
      <p className="mb-5">
        {badges.filter(({ earnedAt }) => earnedAt).length} of {badges.length} earned
      </p>
      {badgeGroups.map((group) => {
        const members = badges.filter(({ ruleType }) => challengeRules[ruleType].group === group);
        if (members.length === 0) return null;
        return (
          <section key={group} aria-label={group} className="mb-7">
            <h3 className="mb-3.5 font-display text-large leading-none font-extrabold">{group}</h3>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.75rem,1fr))] gap-x-3 gap-y-5.5">
              {members.map((badge) => (
                <li key={badge.id}>
                  <BadgeDetails badge={badge} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

function BadgeDetails({ badge }: { badge: MyBadge }) {
  const { title, description, metal, progress, needed, earnedAt } = badge;
  return (
    <>
      <BadgeImage {...badge} isEarned={earnedAt !== null} className="size-22" />
      <p className="mt-2 font-semibold wrap-anywhere">{title}</p>
      <p className="wrap-anywhere">{description}</p>
      <p className="mt-0.5 text-small tabular-nums">
        {earnedAt
          ? `${sentenceCase(metal)}, ${formatDate(earnedAt)}`
          : `${progress.toLocaleString('en')} of ${needed.toLocaleString('en')}`}
      </p>
    </>
  );
}
