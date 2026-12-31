# Contributing

Thanks for helping improve the License Plate Generator. See [README.md](./README.md) for setup and how the app works.

## Development workflow

1. Install dependencies with `npm install` (Node.js 26 or newer).
2. Run `npm run dev` and open http://localhost:5173.
3. Before opening a pull request, run:

   ```
   npm run typecheck
   npm test
   npm run lint
   ```

`npm run lint` runs `oxlint`, the layer check (`scripts/check-layers.mjs`) and `prettier --check .`. To fix formatting, run `npx prettier --write <files>`.

## Frontend layers

`src/` follows a Feature-Sliced Design subset — `app`, `pages`, `features`, `entities`, `shared` — and imports may only point downwards: `app` may import from `pages`, `features`, `entities` and `shared`, `pages` from `features` and below, and so on, with `shared` at the bottom. Colocated tests are exempt because they bootstrap the app-level i18n bundle. `scripts/check-layers.mjs`, run by `npm run lint`, enforces this together with the directory structure. The root `shared/` (`protocol.ts`, `limits.ts`) is used by both server and client, so it stays outside `src/` and outside the layering.

## Commit messages

Commits follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>(<optional scope>): <description>
```

- Use a lowercase, imperative description with no trailing period, for example `fix(settings): keep weights when interval changes`.
- Common types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `build`, `ci`.
- Mark breaking changes with `!` after the type or scope, or with a `BREAKING CHANGE:` footer.

## Pull requests

- Keep each pull request focused on one change.
- Add or update tests for behavior changes. Server tests live in `server/*.test.ts`, and frontend tests live next to the module they test, e.g. `src/entities/plate/Plate.test.tsx`.
- Update the README when user-facing behavior or the API changes.
- Translations must be added to every language in `src/app/locales/` (`pt-BR`, `es`, and `en-US`).
- Languages and setting limits live in `shared/limits.ts`; REST and socket types live in `shared/protocol.ts`.

## Adding a plate format

1. Add the country and regex to `server/PlateFormats.ts`. The regex must use the `/g` flag.
2. Add the country flag as `public/flags/<CODE>.svg`.
3. Add tests in `server/plates.test.ts`.
