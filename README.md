# Sonomad
![Preview](https://i.imgur.com/A22jIkn.png)

![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6)
![React](https://img.shields.io/badge/React-19-149ECA)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-0EA5E9)
![Express](https://img.shields.io/badge/Express-5-404040)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%2B-4169E1)
![Architecture](https://img.shields.io/badge/Architecture-Client--server-success)

A web app for discovering music from around the world through an interactive 3D globe. Non-commercial university project that runs locally.
## Setup on Windows

You need Node.js 24, Git and PostgreSQL 16 or newer. While installing PostgreSQL, choose a password for the user `postgres` and keep port 5432.

```powershell
npm install
npm run db:setup
npm run db:migrate
npm run db:seed
npm run dev
```

`db:setup` asks for the password of the user `postgres`, which it does not store. It creates `server/.env` with random secrets, the user `sonomad` and the databases `sonomad` and `sonomad_test`.

The app is then at http://localhost:5173 and the API at http://localhost:3000/api.

## Import of the catalogue

1. Download `mbdump.tar.bz2` and `mbdump-derived.tar.bz2` from the newest folder in https://data.metabrainz.org/pub/musicbrainz/data/fullexport/ (about 8.4 GB).
2. Set `MB_DUMP_DIR` in `server/.env` to their folder.
3. Run the steps in this order. `--countries` limits the import to a sample.

```powershell
npm run import -- mb:load
npm run import -- geo
npm run import -- genres
npm run import -- artists --countries=HR,ML
npm run import -- origin
npm run import -- audio --countries=HR,ML
npm run import -- texts --countries=HR,ML
npm run import -- publish
npm run import -- report --countries=HR,ML
```

`npm run import -- all` runs everything for the whole world. Every step can be stopped and started again. The Windows version of `tar` is used to extract the dump.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | client and server |
| `npm run db:migrate` | apply new migrations; `-- down` reverts the last one |
| `npm run db:seed` | add missing regions, countries, overrides and challenges; never changes existing rows |
| `npm run admin:create` | create an administrator, or give the role to an existing account |
| `npm run typecheck`, `npm run lint` | static checks |
| `npm test` | all tests; `test:unit` runs without a database |

The integration tests delete everything in `sonomad_test`. They never touch `sonomad`.

## Data sources

Country names, codes and coordinates come from [world-countries](https://github.com/mledoze/countries), licensed under the Open Database License 1.0.

Artists, places and genres come from [MusicBrainz](https://musicbrainz.org): core data is CC0, tags are CC BY-NC-SA 3.0. Descriptions come from the English Wikipedia (CC BY-SA), pictures from Wikimedia Commons under the licence stored with each picture. Tracks and previews come from Deezer and iTunes; the app never stores audio.
