import { type ComponentPropsWithRef, useId } from 'react';
import { describeError, Field } from './Field.tsx';

interface TextFieldProps extends ComponentPropsWithRef<'input'> {
  label: string;
  error?: string | undefined;
}

export function TextField({ label, error, className = '', ...props }: TextFieldProps) {
  const id = useId();
  return (
    <Field id={id} label={label} error={error} className={className}>
      <input
        id={id}
        type="text"
        {...describeError(id, error)}
        className="mt-1 block h-11 w-full border-2 border-current px-2"
        {...props}
      />
    </Field>
  );
}
