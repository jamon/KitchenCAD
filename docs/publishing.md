# Building and publishing KitchenCAD

[Build KitchenCAD](../.github/workflows/build.yml) tests pull requests, deploys `main` to GitHub Pages, and publishes the standalone file on version tags. The optional game companion is not part of the web build.

## Local check

With Node.js 24 and npm, run `npm ci` and then `npm run check` from the repository root. The checks run the tests, type-check the editor, build it, and confirm that `dist/` contains only `index.html`. The [final build step](../scripts/finish-build.mjs) embeds the project license and Vite’s dependency notices in that file. Do not commit `dist/`.

Open the file directly in a browser. **Advanced** shows the package version and short commit ID. Local builds include `-modified` for uncommitted changes or `local` if Git metadata is unavailable. The number beside the layout name belongs to the design, not the app.

## First Pages deployment

1. Enable Actions on the GitHub repository. Under **Settings → Pages → Build and deployment**, select **GitHub Actions** as the source. If the `github-pages` environment has deployment restrictions, allow `main`.
2. The default **Copy link** destination is `https://jamon.github.io/KitchenCAD/`. For a fork or a custom domain, set the repository variable `VITE_PUBLIC_URL` under **Settings → Secrets and variables → Actions → Variables** to the full public editor URL, including its path. This is a public build setting, not a secret. Use the same environment variable for local builds.
3. Push the reviewed changes to `main` or run **Actions → Build KitchenCAD → Run workflow** on `main`. The Pages job uploads only the built site. If Pages was not configured for the first push, rerun the workflow after enabling it.
4. Open the deployment URL in Firefox and Chromium. Check the build under **Advanced**, save and reload a draft, and open a shared link in another browser. Confirm the name, seed, and numbered pairs before adding a copy. Export a backup and import it into the offline file. Link to the live site from the README once it is reachable.

## Publish a release

1. On `main`, update the package and lockfile versions together with `npm version <version> --no-git-tag-version` if needed. Date the matching [changelog](../CHANGELOG.md) entry, review the diff, and run `npm run check`.
2. Commit and push the release changes. Check the Pages deployment before tagging that exact commit.
3. For version `0.1.0`, create the tag with `git tag -a v0.1.0 -m "KitchenCAD 0.1.0"` and publish it with `git push origin v0.1.0`. **Pushing the tag publishes a GitHub Release.** The build refuses a tag that does not match `v` plus the package version.
4. Download `KitchenCAD.html` from the release and open it offline. Check the build, license notices, and share destination. Link the first release from the README once the asset is available.

Tag builds do not redeploy Pages. If a release job fails after creating a release, check its assets before retrying. Do not move a published tag to a different commit.
