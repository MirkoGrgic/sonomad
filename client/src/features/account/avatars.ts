import type { AvatarKey } from '@sonomad/shared';

const files = import.meta.glob<string>('./avatars/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
});

export const avatarUrl = (key: AvatarKey) => files[`./avatars/${key}.svg`];

/** Each instrument has the colour of its region, so the name of the region stands beside it. */
export const avatars: Record<AvatarKey, { name: string; region: string }> = {
  gusle: { name: 'Gusle', region: 'Balkans' },
  nyckelharpa: { name: 'Nyckelharpa', region: 'Nordics' },
  accordion: { name: 'Accordion', region: 'Western Europe' },
  cimbalom: { name: 'Cimbalom', region: 'Central & Eastern Europe' },
  oud: { name: 'Oud', region: 'Middle East & North Africa' },
  djembe: { name: 'Djembe', region: 'West Africa' },
  likembe: { name: 'Likembe', region: 'Central Africa' },
  krar: { name: 'Krar', region: 'East Africa' },
  timbila: { name: 'Timbila', region: 'Southern Africa' },
  dombra: { name: 'Dombra', region: 'Central Asia & Caucasus' },
  tabla: { name: 'Tabla', region: 'South Asia' },
  shamisen: { name: 'Shamisen', region: 'East Asia' },
  gong: { name: 'Gong', region: 'Southeast Asia' },
  maracas: { name: 'Maracas', region: 'Latin America & Caribbean' },
  banjo: { name: 'Banjo', region: 'North America' },
  didgeridoo: { name: 'Didgeridoo', region: 'Oceania' },
};
