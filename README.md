# VKS Signer App

[Apache-2.0 license](LICENSE) · [Security reporting](SECURITY.md)

Browser interface for a VKS signer node. The UI displays signer state and transaction intent, and lets an authorized operator approve or reject requests. It is not a signing backend or a substitute for cryptographic access rules: required participants must be enforced by the key's access structure, not just by UI policy.

## Local development

Install [mise](https://mise.jdx.dev/), then run from this repository:

```sh
mise install
mise run install
mise run mock
```

In a second terminal, run `mise run dev` and open `http://127.0.0.1:5188`. The finite synthetic [Mockoon demo](mock/README.md) listens on `127.0.0.1:18280/v1`; it does not perform real signing. Do not enter production credentials into the demo.

On the connection screen, enter the node address without the final `/v1`, for example `https://signer.example.com`; the UI adds that API segment. Provision users and authentication on the signer separately. The UI uses signer sessions, including password/TOTP enrollment, verification and activation as required by server policy, not a shared node API key. A request returning 401 triggers session revalidation; the captured session is cleared only when its session probe also returns 401. Node addresses persist locally; authorization remains scoped to the captured node/session context.

## Checks and generation

```sh
mise run check
mise run vuln
```

`check` verifies client drift and boundaries, lints, type-checks, checks finite mock fixtures, builds once, and dry-runs Cloudflare packaging. It neither deploys nor publishes. `cloudflare:check` consumes an existing `dist` bundle: run `mise run build` first when invoking it separately.

`mise run generate:api` fetches the full immutable `contractRef` commit from `https://github.com/vilna-io/vks-openapi.git` into a temporary Git repository and reads only `signer/public.gen.yaml`. No sibling checkout is required. `mise run verify:api` regenerates in a temporary tree and compares all generated files without rewriting the checkout. Missing or non-SHA inputs and acquisition failures fail explicitly. Generated files are committed, not manually edited.

## Self-hosting

Run the published Docker image; no source build is required. Set `SIGNER_API_URL` to the complete API base URL, including `/v1`. The Nginx image listens on port 8080:

Distribute the entire `dist` directory: it includes the app's `LICENSE`, Vite's generated `THIRD-PARTY-NOTICES.md` for bundled dependencies, and full font copyright/OFL texts under `licenses/`. These notices are included in both Docker's static root and Cloudflare assets; build tools and private source/configuration are not copied into the notice output.

```sh
docker pull ghcr.io/vilna-io/vks-signer-app:latest
docker run --rm -p 8080:8080 -e SIGNER_API_URL=https://signer.example.com/v1 ghcr.io/vilna-io/vks-signer-app:latest
```

Keep the installation up to date by pulling `latest` and recreating the container, or follow the self-hosting update path below. For source builds, `mise run build` produces `dist` and `mise run docker:build` produces `vks-signer-app:local`. Runtime configuration comes from `public/runtime-config.js`.

### Verify the image

Release images are signed by the **Release image** workflow of this repository. Check an image by digest with [cosign](https://docs.sigstore.dev/cosign/) before running it; the digest of each release is in that workflow run's job summary, and `docker buildx imagetools inspect ghcr.io/vilna-io/vks-signer-app:<version>` shows the digest of a tag:

```sh
cosign verify ghcr.io/vilna-io/vks-signer-app@sha256:<digest> \
  --certificate-identity https://github.com/vilna-io/vks-signer-app/.github/workflows/release.yml@refs/heads/main \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com
```

A tag is a moving reference; verify the digest you actually run.

### Self-hosting with a signer

The signer's `deploy/` directory contains a Compose file that can run this UI next to the signer, and an update script that resolves a release tag to its digest, verifies the signature above, and pins the verified digest before restarting. Use that script to update the UI together with the signer. The UI image comes from the `SIGNER_UI_IMAGE` variable of the signer's Compose file; the script sets it to the verified digest, and you can set it yourself to run a specific release. See the signer's `deploy/` directory for the current files and instructions.

The Docker image identifies this application, its public source repository and Vilna LLC in its metadata. Release builds also record the application version and source commit, and build the `MAJOR.MINOR.PATCH` version into the bundle; development and other builds report `0.0.0`.

Serve production UI and API over HTTPS. HTTP is for local development only; an HTTPS page cannot call an HTTP API. The signer must allow the exact UI origin through its CORS configuration, including `Authorization`, `Content-Type`, and `X-Signer-Activity` request headers where used. Requests omit browser cookies and reject redirects. Do not cache authentication or secret responses: preserve server `Cache-Control: no-store`, and exclude API/session responses from CDN and service-worker caching. Do not put secrets in static runtime configuration.

Cloudflare uses `scripts/cloudflare-worker.mjs` and the generic asset configuration in `wrangler.toml`. `mise run preview` builds and serves local Worker assets. Configure your own domain separately when deploying; packaging checks do not upload or deploy.

## Candidate image releases

The manual **Release image** workflow builds and qualifies Linux AMD64 and ARM64 images on native runners. Supply a candidate version such as `v0.2.0-rc.1`; publication defaults to off. Qualification uses the selected source commit, checks unprivileged execution and OCI version/revision labels, extracts the complete `/usr/share/nginx/html` tree, compares its files against HTTP responses, exercises SPA routing and runtime configuration, and opens the node connection UI in Chromium.

For the same local artifact interface (Docker Buildx and Chromium dependencies required):

```sh
npm install --prefix .local/release-browser --no-save --package-lock=false playwright@1.65.2
.local/release-browser/node_modules/.bin/playwright install --with-deps chromium
export RELEASE_VERSION=v0.2.0-rc.1 SOURCE_REVISION="$(git rev-parse HEAD)"
export TARGET_ARCH=amd64 # Repeat with arm64; cross-architecture execution requires QEMU.
export PLAYWRIGHT_MODULE="$PWD/.local/release-browser/node_modules/playwright/index.mjs"
mise run release:build
mise run release:qualify
```

Archives, checksums, extracted static trees and browser screenshots are under `.local/release/<arch>/`. Build from the clean source revision named by `SOURCE_REVISION`. The qualification command loads the saved archive, not a rebuilt image, and removes its temporary container afterward. Its output records host and target architecture; local cross-architecture runs are emulated.

Only a successful default-branch run with `publish` enabled can enter the separate GHCR write-permission job. It downloads and verifies the checked archives, pushes those exact images under versioned architecture tags, creates the versioned multi-platform index, then signs that index digest with keyless Sigstore signing (the job's GitHub OIDC identity) and prints the digest and the verify command in the job summary. Docker metadata preserves the exact `v`-prefixed version and also tags normal releases (including `v0.x.y`) as `latest`; prereleases receive only their exact version tag. No extra version aliases are created. Existing version tags are never intentionally overwritten; registry lookup errors fail closed. No package publication, Cloudflare deployment or production configuration is involved.

## Safety and contributions

Approval consent is tied to the displayed intent and live request context. Expired sessions, changed intent, preparation failures, or display failures must not enable approval. Browser qualification must exercise these cases with synthetic transactions before production use.

Submit focused changes with a reproduction and the relevant mise checks. Never include tokens, passwords, key shares, or real signing payloads in issues or fixtures. Report suspected vulnerabilities confidentially as described in [SECURITY.md](SECURITY.md), not in public issues.
