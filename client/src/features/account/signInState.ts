import { z } from 'zod';

/** What the user wanted to do before signing in. It travels with the address of the form. */
const schema = z.object({
  save: z.object({ id: z.number(), name: z.string() }).optional(),
  /** The page to open afterwards, instead of the globe. */
  next: z.enum(['/profile', '/admin']).optional(),
});

export type SignInState = z.infer<typeof schema>;

export const readSignInState = (state: unknown): SignInState => schema.safeParse(state).data ?? {};
export const savingArtist = (state: unknown) => readSignInState(state).save;
