import { IconChevronDown } from '@tabler/icons-react';
import { type ComponentPropsWithRef, useId } from 'react';
import { describeError, Field } from './Field.tsx';

interface SelectProps extends ComponentPropsWithRef<'select'> {
  label: string;
  /** For a control whose meaning is clear without a visible label, such as "All countries". */
  hidesLabel?: boolean;
  error?: string | undefined;
  /** The text of the empty value. Without it, a value must be chosen. */
  empty?: string;
  options: { value: string | number; name: string }[];
}

export function Select(props: SelectProps) {
  const { label, hidesLabel = false, error, empty, options, className = '', ...rest } = props;
  const id = useId();
  const control = (
    <span className={`relative block ${hidesLabel ? className : 'mt-1'}`}>
      <select
        id={id}
        aria-label={hidesLabel ? label : undefined}
        {...describeError(id, error)}
        className="block h-11 w-full cursor-pointer appearance-none truncate border-2 border-current pr-10 pl-2 [&>option]:bg-bg [&>option]:text-text"
        {...rest}
      >
        {empty !== undefined && <option value="">{empty}</option>}
        {options.map(({ value, name }) => (
          <option key={value} value={value}>
            {name}
          </option>
        ))}
      </select>
      <IconChevronDown
        size={20}
        className="pointer-events-none absolute top-3 right-3"
        aria-hidden
      />
    </span>
  );
  if (hidesLabel) return control;
  return (
    <Field id={id} label={label} error={error} className={className}>
      {control}
    </Field>
  );
}
