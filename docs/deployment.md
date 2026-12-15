# Deploying art.dcesares.dev

The GitHub Actions workflow verifies pull requests. A push to `main` or a manual run can publish the Worker and upload photos to R2.

## Configure GitHub Actions

In the Art repository, open **Settings → Secrets and variables → Actions → Secrets**. Add these as repository secrets.

- `CLOUDFLARE_ACCOUNT_ID` identifies the account hosting `art-dcesares-dev`.
- `CLOUDFLARE_API_TOKEN` authenticates Wrangler. Follow [Cloudflare’s GitHub Actions guide](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/) to scope the **Edit Cloudflare Workers** token to the deployment account and the `dcesares.dev` zone. The token also needs [object write access](https://developers.cloudflare.com/r2/api/tokens/) to `art-dcesares-photos` for the photo upload.

The deploy job reads repository secrets directly. It has no GitHub environment and does not read Actions variables. Keep credentials out of source files and logs.

A missing secret stops the job before the build. This check only confirms that the values are present. During an authorized release, check that both the R2 sync and the Worker deployment finish successfully.
