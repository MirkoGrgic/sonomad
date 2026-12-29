import { artistCountrySchema, type AudioProfile } from '@sonomad/shared';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { addArtist } from '../../api/admin.ts';
import { EditForm } from '../../components/EditForm.tsx';
import { Select } from '../../components/Select.tsx';
import { useAdminPlayer } from './AdminApp.tsx';
import { useCountries, useRefresh } from './adminQueries.ts';
import { RowPicture } from './DataTable.tsx';
import { BackLink, PageTitle } from './PageTitle.tsx';
import { ProfileSearch, providerNames } from './ProfileSearch.tsx';

/** For artists that MusicBrainz does not have. */
export function AddArtistPage() {
  const player = useAdminPlayer();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const countries = useCountries();
  const [profile, setProfile] = useState<AudioProfile | null>(null);

  return (
    <div className="max-w-230">
      <BackLink to="/admin/artists">Back to artists</BackLink>
      <PageTitle>Add artist</PageTitle>
      {profile ? (
        <>
          <div className="mb-5 flex items-center gap-4">
            <RowPicture url={profile.pictureUrl} />
            <div>
              <p className="font-semibold">{profile.name}</p>
              <p className="text-small">{providerNames[profile.provider]}</p>
            </div>
          </div>
          <EditForm
            schema={artistCountrySchema}
            action="Add artist"
            onCancel={() => setProfile(null)}
            onSubmit={async ({ countryCode }) => {
              const { provider, externalId } = profile;
              const id = await addArtist({ provider, externalId, countryCode });
              await navigate(`/admin/artists/${id}`, { replace: true });
              await refresh();
            }}
            fields={(field) => (
              <Select
                label="Country"
                empty="Choose a country"
                options={(countries.data?.countries ?? []).map(({ code, name }) => ({
                  value: code,
                  name,
                }))}
                autoFocus
                {...field('countryCode')}
              />
            )}
          />
        </>
      ) : (
        <>
          <p className="mb-4">Choose the profile of the artist. Its name and tracks are copied.</p>
          <ProfileSearch
            name=""
            player={player}
            onChoose={(chosen) => {
              player.stop();
              setProfile(chosen);
            }}
          />
        </>
      )}
    </div>
  );
}
