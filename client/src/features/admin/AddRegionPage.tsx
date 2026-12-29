import { regionNameSchema } from '@sonomad/shared';
import { useNavigate } from 'react-router';
import { addRegion } from '../../api/admin.ts';
import { EditForm } from '../../components/EditForm.tsx';
import { TextField } from '../../components/TextField.tsx';
import { useRefresh } from './adminQueries.ts';
import { BackLink, PageTitle } from './PageTitle.tsx';

export function AddRegionPage() {
  const navigate = useNavigate();
  const refresh = useRefresh();
  return (
    <>
      <BackLink to="/admin/regions">Back to regions</BackLink>
      <PageTitle>Add region</PageTitle>
      <p className="mb-4">The new region is an extra one. You choose its countries next.</p>
      <EditForm
        schema={regionNameSchema}
        action="Add region"
        onCancel={() => void navigate('/admin/regions')}
        onSubmit={async ({ name }) => {
          await navigate(`/admin/regions/${await addRegion(name)}`, { replace: true });
          await refresh();
        }}
        fields={(field) => (
          <TextField label="Name" autoFocus autoComplete="off" {...field('name')} />
        )}
      />
    </>
  );
}
