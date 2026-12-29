import { newGenreSchema } from '@sonomad/shared';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { addGenre, getGenres } from '../../api/admin.ts';
import { EditForm } from '../../components/EditForm.tsx';
import { Select } from '../../components/Select.tsx';
import { TextField } from '../../components/TextField.tsx';
import { useRefresh } from './adminQueries.ts';
import { BackLink, PageTitle } from './PageTitle.tsx';

export function AddGenrePage() {
  const navigate = useNavigate();
  const refresh = useRefresh();
  const { data } = useQuery({
    queryKey: ['admin', 'genres', {}],
    queryFn: ({ signal }) => getGenres({}, signal),
  });
  return (
    <>
      <BackLink to="/admin/genres">Back to genres</BackLink>
      <PageTitle>Add genre</PageTitle>
      <EditForm
        schema={newGenreSchema}
        action="Add genre"
        onCancel={() => void navigate('/admin/genres')}
        onSubmit={async (genre) => {
          await navigate(`/admin/genres/${await addGenre(genre)}`, { replace: true });
          await refresh();
        }}
        fields={(field) => (
          <>
            <TextField label="Name" autoFocus autoComplete="off" {...field('name')} />
            <Select
              label="Main genre"
              empty="Choose a main genre"
              options={(data?.mainGenres ?? []).map(({ id, name }) => ({ value: id, name }))}
              {...field('parentId')}
            />
          </>
        )}
      />
    </>
  );
}
