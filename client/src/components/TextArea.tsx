import { type ComponentPropsWithRef, useId } from 'react';
import { describeError, Field } from './Field.tsx';

interface TextAreaProps extends ComponentPropsWithRef<'textarea'> {
  label: string;
  error?: string | undefined;
}

export function TextArea({ label, error, ...props }: TextAreaProps) {
  const id = useId();
  return (
    <Field id={id} label={label} error={error}>
      <textarea
        id={id}
        rows={6}
        {...describeError(id, error)}
        className="mt-1 block w-full border-2 border-current p-2"
        {...props}
      />
    </Field>
  );
}
