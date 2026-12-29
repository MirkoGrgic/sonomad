import { readFileSync } from 'node:fs';
import { avatarKeys } from '@sonomad/shared';
import { expect, test } from 'vitest';
import { avatars } from './avatars.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('there is one picture for each main region, in its colour', () => {
  const { regions } = JSON.parse(read('../../../../server/seeds/geography.json')) as {
    regions: { name: string; kind: string; color: string }[];
  };
  const main = regions.filter((region) => region.kind === 'main');
  const pictures = avatarKeys.map((key) => {
    const [, color] = /<path fill="(#\w+)" d="M9 9h70/.exec(read(`./avatars/${key}.svg`)) ?? [];
    return { name: avatars[key].region, color };
  });
  expect(pictures).toEqual(main.map(({ name, color }) => ({ name, color })));
});
