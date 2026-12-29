import type { ReactNode } from 'react';
import type { z } from 'zod';
import { useForm } from '../lib/useForm.ts';
import { FormButtons } from './FormButtons.tsx';

interface EditFormProps<T> {
  schema: z.ZodType<T>;
  action: string;
  fields: (field: ReturnType<typeof useForm>['field']) => ReactNode;
  onSubmit: (values: T) => Promise<unknown>;
  onCancel: () => void;
  /** For a form with many pictures. */
  isWide?: boolean;
}

/** A form that opens in place of what it changes. */
export function EditForm<T>(props: EditFormProps<T>) {
  const { schema, action, fields, onSubmit, onCancel, isWide = false } = props;
  const form = useForm(schema, onSubmit);
  return (
    <form
      noValidate
      className={isWide ? 'max-w-180' : 'max-w-90'}
      onSubmit={(event) => void form.onSubmit(event)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel();
      }}
    >
      <div className="flex flex-col gap-4 *:data-field:max-w-90">{fields(form.field)}</div>
      <p role="alert" className="mt-3 empty:hidden">
        {form.message}
      </p>
      <FormButtons action={action} isPending={form.isPending} onCancel={onCancel} />
    </form>
  );
}
