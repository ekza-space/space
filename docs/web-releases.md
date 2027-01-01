# Web releases

[Client source](https://github.com/ekza-space/space) · [Change log](../CHANGELOG.md) · [Mobile builds](../mobile/README.md)

The online world runs at [space.ekza.io](https://space.ekza.io). The iOS and Android shells load that address. A web release changes the online experience when the client reloads. Changes to the native shells or bundled offline pages require their own builds.

## Prepare a candidate

1. Start from the current public `main` and record the commit under review. Check that the release checkout comes from `ekza-space/space`. Keep the original private Git history separate.
2. Review [the changelog](../CHANGELOG.md). For player-facing changes, update the web version in `package.json` and the two root version fields in `package-lock.json`. Keep dependency and mobile versions independent.
3. From the repository root, run the following checks with Node.js 24 and npm.

```sh
npm ci
npm run ts:check
npm test
npm run build
npm run preview -- --host 127.0.0.1
```

The Vite build writes `dist/` and downloads the pinned OMOBA practice release. The compiled client defaults to the live room service. Use an isolated server for multiplayer tests and synthetic data for account and chat checks.

## Verify the web release

- Confirm the hosting project uses the intended Git repository, branch and exact commit. The provider's project name alone is insufficient. Verify the root directory, Node version and any branch filters before relying on a preview.
- Open `/space/1?stats=1` on desktop and in a phone viewport. Confirm the diagnostics show the expected web version. Verify the hall, navigation and avatar loading. Check a direct game link and the browser console.
- Record the last working production deployment and the candidate privately. The owner has authorized routine web releases through the existing pipeline under [AGENTS.md](../AGENTS.md). Push the verified changes to `main` without a separate confirmation unless the owner limits the task to local or branch work. After release, repeat the read-only checks on the live domain and record the release date, version and source revision.
- If the live checks fail, restore the previous working deployment, verify the domain and investigate the candidate. Confirm that the next release will build from the intended source.

The room service, Registry, GPU agents and database have independent release processes. Keep their access tokens and signing files outside the checkout.
