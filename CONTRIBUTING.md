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

`npm run lint` runs `oxlint` and `prettier --check .`. To fix formatting, run `npx prettier --write <files>`.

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
- Add or update tests for behavior changes. Server tests live in `server/*.test.ts`, and component tests live next to the component in `src/components/*.test.tsx`.
- Update the README when user-facing behavior or the API changes.
- Translations must be added to every language in `src/locales/` (`pt-BR`, `es`, and `en-US`).
- Languages and setting limits live in `shared/limits.ts`; REST and socket types live in `shared/protocol.ts`.

## Adding a plate format

1. Add the country and regex to `server/PlateFormats.ts`. The regex must use the `/g` flag.
2. Add the country flag as `public/flags/<CODE>.svg`.
3. Add tests in `server/plates.test.ts`.
