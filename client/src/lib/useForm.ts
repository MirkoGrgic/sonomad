import { type FormEvent, useState } from 'react';
import type { z } from 'zod';
import { ApiError, messageOf } from '../api/request.ts';

/**
 * Checks a form with the schema of the API and sends it. Messages appear after submitting and
 * disappear when the field is edited.
 */
export function useForm<T>(schema: z.ZodType<T>, send: (values: T) => Promise<unknown>) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [isPending, setIsPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (isPending) return;
    const form = event.currentTarget;
    const show = (fields: Record<string, string>) => {
      setErrors(fields);
      // The first one on the screen, whatever the order of the messages is.
      const wrong = [...form.elements].find((item) => (item.getAttribute('name') ?? '') in fields);
      if (wrong instanceof HTMLElement) wrong.focus();
    };

    setMessage('');
    const result = schema.safeParse(Object.fromEntries(new FormData(form)));
    if (!result.success) {
      const issues = result.error.issues.map((issue) => [issue.path.join('.'), issue.message]);
      // The first message of a field is the most basic one.
      show(Object.fromEntries(issues.reverse()) as Record<string, string>);
      return;
    }
    setErrors({});
    setIsPending(true);
    try {
      await send(result.data);
    } catch (error) {
      const fields = error instanceof ApiError ? error.fields : {};
      if (Object.keys(fields).length > 0) show(fields);
      else setMessage(messageOf(error));
    } finally {
      setIsPending(false);
    }
  }

  const field = (name: string) => ({
    name,
    error: errors[name],
    onChange: () =>
      setErrors((all) => Object.fromEntries(Object.entries(all).filter(([key]) => key !== name))),
  });

  return { onSubmit, field, message, isPending };
}
