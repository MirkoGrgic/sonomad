import { collectionNameSchema } from '@sonomad/shared';
import { FormButtons } from '../../components/FormButtons.tsx';
import { TextField } from '../../components/TextField.tsx';
import { useForm } from '../../lib/useForm.ts';

interface NameFormProps {
  /** Text of the button that sends the form. */
  action: string;
  name?: string;
  className?: string;
  onSubmit: (name: string) => Promise<unknown>;
  onCancel: () => void;
}

/** For a new collection and for a new name of an existing one. */
export function NameForm({ action, name, className = '', onSubmit, onCancel }: NameFormProps) {
  const form = useForm(collectionNameSchema, (values) => onSubmit(values.name));
  return (
    <form noValidate className={className} onSubmit={(event) => void form.onSubmit(event)}>
      <TextField
        label="Name of the collection"
        defaultValue={name}
        autoComplete="off"
        autoFocus
        {...form.field('name')}
      />
      <p role="alert" className="mt-1 empty:hidden">
        {form.message}
      </p>
      <FormButtons action={action} isPending={form.isPending} onCancel={onCancel} />
    </form>
  );
}
