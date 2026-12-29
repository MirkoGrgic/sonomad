import {
  type AdminChallenge,
  type ArtworkKey,
  artworkKeys,
  artworks,
  challengeRules,
  continents,
  type Metal,
  metals,
  type RuleType,
  ruleTypes,
} from '@sonomad/shared';
import { type ChangeEvent, useId, useState } from 'react';
import { Select } from '../../components/Select.tsx';
import { TextField } from '../../components/TextField.tsx';
import type { useForm } from '../../lib/useForm.ts';
import { sentenceCase } from '../../lib/text.ts';
import { BadgeImage } from '../badges/BadgeImage.tsx';
import { useChallenges, useRegions } from './adminQueries.ts';

type FieldProps = ReturnType<ReturnType<typeof useForm>['field']>;
interface FieldsProps {
  field: (name: string) => FieldProps;
  /** The values of a challenge that exists. */
  challenge?: AdminChallenge;
}

/** The condition: what is counted, how much is needed, and where. */
export function RuleFields({ field, challenge }: FieldsProps) {
  const [rule, setRule] = useState<RuleType | ''>(challenge?.ruleType ?? '');
  const regions = useRegions();
  const type = field('ruleType');
  return (
    <>
      <Select
        label="Condition"
        empty="Choose a condition"
        options={ruleTypes.map((value) => ({ value, name: challengeRules[value].name }))}
        defaultValue={rule}
        autoFocus={challenge !== undefined}
        {...type}
        onChange={(event: ChangeEvent<HTMLSelectElement>) => {
          type.onChange();
          setRule(event.target.value as RuleType | '');
        }}
      />
      {rule === 'region_countries' && (
        <Select
          // The list is loaded after the form opens.
          key={regions.isSuccess ? 'loaded' : 'loading'}
          label="Region"
          empty="Choose a region"
          options={(regions.data?.regions ?? []).map(({ slug, name }) => ({ value: slug, name }))}
          defaultValue={challenge?.region?.slug}
          {...field('region')}
        />
      )}
      {rule === 'continent_countries' && (
        <Select
          label="Continent"
          empty="Choose a continent"
          options={continents.map((name) => ({ value: name, name }))}
          defaultValue={challenge?.continent ?? undefined}
          {...field('continent')}
        />
      )}
      {rule && (
        <TextField
          label={challengeRules[rule].amount}
          inputMode="numeric"
          autoComplete="off"
          defaultValue={challenge?.amount}
          {...field('amount')}
        />
      )}
    </>
  );
}

/** The metal and one of the prepared drawings that no other active challenge has in it. */
export function ArtworkFields({ field, challenge }: FieldsProps) {
  const id = useId();
  const { data } = useChallenges();
  const [metal, setMetal] = useState<Metal>(challenge?.metal ?? 'bronze');
  const [chosen, setChosen] = useState<ArtworkKey | null>(challenge?.artworkKey ?? null);
  const metalField = field('metal');
  const { error, ...artworkField } = field('artworkKey');
  const used = new Set(
    (data?.challenges ?? [])
      .filter((other) => other.isActive && other.metal === metal && other.id !== challenge?.id)
      .map((other) => other.artworkKey),
  );
  return (
    <>
      <Select
        label="Metal"
        options={metals.map((value) => ({ value, name: sentenceCase(value) }))}
        value={metal}
        autoFocus={challenge !== undefined}
        {...metalField}
        onChange={(event: ChangeEvent<HTMLSelectElement>) => {
          metalField.onChange();
          artworkField.onChange();
          setMetal(event.target.value as Metal);
        }}
      />
      {data && (
        <fieldset aria-describedby={error ? id : undefined}>
          <legend className="font-semibold">Drawing</legend>
          <p className="mb-2">Only drawings that no other active challenge has in this metal.</p>
          {error && (
            <p id={id} className="mb-2">
              {error}
            </p>
          )}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-1">
            {artworkKeys
              .filter((key) => !used.has(key))
              .map((key) => (
                <label
                  key={key}
                  className="flex cursor-pointer flex-col items-center gap-1 border-2 border-transparent p-2 text-center text-small hover:underline has-checked:border-text has-checked:font-semibold has-focus-visible:outline-2 has-focus-visible:outline-current"
                >
                  <input
                    type="radio"
                    value={key}
                    className="sr-only"
                    checked={key === chosen}
                    {...artworkField}
                    onChange={() => {
                      artworkField.onChange();
                      setChosen(key);
                    }}
                  />
                  <BadgeImage artworkKey={key} metal={metal} className="size-12" />
                  {artworks[key]}
                </label>
              ))}
          </div>
        </fieldset>
      )}
    </>
  );
}
