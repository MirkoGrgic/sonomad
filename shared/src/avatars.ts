/** The prepared profile pictures: one instrument for each main region. */
export const avatarKeys = [
  'gusle',
  'nyckelharpa',
  'accordion',
  'cimbalom',
  'oud',
  'djembe',
  'likembe',
  'krar',
  'timbila',
  'dombra',
  'tabla',
  'shamisen',
  'gong',
  'maracas',
  'banjo',
  'didgeridoo',
] as const;

export type AvatarKey = (typeof avatarKeys)[number];
