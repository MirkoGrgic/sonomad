import { z } from 'zod';
import { avatarKeys } from './avatars.ts';

/** Messages are shown under the fields of the forms. */
const displayNameSchema = z
  .string('Enter a name.')
  .trim()
  .min(1, 'Enter a name.')
  .max(40, 'Use at most 40 characters.');
const emailSchema = z
  .string('Enter an e-mail address.')
  .trim()
  .max(254, 'Use at most 254 characters.')
  .pipe(z.email('Enter a valid e-mail address.'));
const newPasswordSchema = z
  .string('Enter a password.')
  .min(8, 'Use at least 8 characters.')
  .max(128, 'Use at most 128 characters.');
/** An existing password is only compared, so the rules for new ones do not apply. */
const passwordSchema = z
  .string('Enter your password.')
  .min(1, 'Enter your password.')
  .max(128, 'Use at most 128 characters.');

export const registerSchema = z.strictObject({
  displayName: displayNameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

export const signInSchema = z.strictObject({ email: emailSchema, password: passwordSchema });

export const displayNameChangeSchema = z.strictObject({ displayName: displayNameSchema });
export const emailChangeSchema = z.strictObject({ email: emailSchema, password: passwordSchema });

/** Only the given values change. A new e-mail address needs the password. */
export const userChangeSchema = z
  .strictObject({
    displayName: displayNameSchema.optional(),
    avatarKey: z.enum(avatarKeys).optional(),
    email: emailSchema.optional(),
    password: passwordSchema.optional(),
  })
  .refine(({ email, password }) => email === undefined || password !== undefined, {
    path: ['password'],
    message: 'Enter your password.',
  });

export const passwordChangeSchema = z.strictObject({
  currentPassword: passwordSchema,
  newPassword: newPasswordSchema,
});

export const accountDeletionSchema = z.strictObject({ password: passwordSchema });

export const userSchema = z.object({
  id: z.number().int().positive(),
  email: z.string(),
  displayName: z.string(),
  avatarKey: z.enum(avatarKeys),
  role: z.enum(['user', 'admin']),
});

/** Null for a guest. */
export const currentUserSchema = z.object({ user: userSchema.nullable() });

export type User = z.infer<typeof userSchema>;
export type CurrentUser = z.infer<typeof currentUserSchema>;
export type UserChange = z.infer<typeof userChangeSchema>;
