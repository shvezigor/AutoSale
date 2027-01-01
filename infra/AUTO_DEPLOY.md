# AutoSale automatic deployment

Complete the host provisioning, migration, and first-deploy gates in [`../docs/operations/hetzner-production.md`](../docs/operations/hetzner-production.md) before enabling this workflow for the Hetzner production environment.

The GitHub Actions workflow in `.github/workflows/ci-deploy.yml` verifies every
pull request and every push to `master`. Production deployment remains disabled
until a real server is prepared and the repository variable below is enabled.
Before installation, Verify audits the production lockfile at high severity, the
full workspace at moderate severity and the independent npm lockfile of the
settings prototype at moderate severity. See the [release checks](../docs/operations/deployment.md#реліз).
The verify job then builds workspace packages, type-checks and runs tests.
Type checks and API tests resolve generated `dist` exports, so running either
before building can use stale local artifacts or fail in a clean checkout.
The build is a quality gate, not a deploy.
Workspace test packages run sequentially and PostgreSQL-backed test files use
bounded Vitest workers, avoiding a burst of temporary database containers.
As observed on 21 October 2026, recent GitHub-hosted jobs did not start because
GitHub reported an account billing lock. Local passing checks do not replace a
successful GitHub run; resolve the account issue and rerun verification before
relying on this gate.
The 24 October dependency refresh pins patched `next`, `zod`, `multer`,
`nodemailer`, `body-parser`, and `fast-uri` in the workspace lockfile. The
dev-only `vitest` and `undici` findings are patched as well. A fresh local
full audit and production audit both report no known vulnerabilities. This is
an advisory scan, not a guarantee that every dependency is safe; repeat it
against the committed lockfile before each release.
A successful GitHub-hosted audit still requires the billing lock to be cleared
and the job rerun; the local result does not substitute for that gate.

## One-time server setup

1. Install Git, Node.js 24, Docker Engine, the Docker Compose plugin, and `curl` on a Linux
   server.
2. Create a dedicated non-root deploy user that can run Docker without `sudo`.
3. Clone this repository into a dedicated absolute directory, for example
   `/srv/autosale`. For a private repository, give the server its own read-only
   GitHub deploy key; the server must be able to run `git fetch origin master`
   without an interactive password.
4. Create `/srv/autosale/.env` from `.env.example` and place all production
   secrets there. Set `NODE_ENV=production`. Never commit that file.
5. If Google service-account access is used, place the JSON credential at
   `/srv/autosale/secrets/google-service-account.json` and restrict its file
   permissions.
6. Run `sh infra/scripts/deploy.sh` once on the server and verify the public
   health URL.

The server checkout must remain deployment-only. Local edits to tracked files
stop the automated deployment instead of overwriting them.

## GitHub production configuration

Create a GitHub Environment named `production`. Store these Environment secrets:

| Secret | Value |
| --- | --- |
| `DEPLOY_HOST` | Server hostname or IP address |
| `DEPLOY_PORT` | SSH port; optional, defaults to `22` |
| `DEPLOY_USER` | Dedicated deploy user |
| `DEPLOY_PATH` | Absolute repository path, such as `/srv/autosale` |
| `DEPLOY_SSH_PRIVATE_KEY` | Private key used only for deployment |
| `DEPLOY_SSH_HOST_KEYS` | Pinned server host-key line from a trusted source |
| `DEPLOY_HEALTHCHECK_URL` | Optional public URL, such as `https://sales-aito.com/login` |

Add the public half of the deployment key to the deploy user's
`~/.ssh/authorized_keys`. Do not use a personal SSH key.

Before enabling deployment, set the public build values `NEXT_PUBLIC_GOOGLE_OAUTH_CLIENT_ID`
and `NEXT_PUBLIC_GOOGLE_PICKER_API_KEY` as production environment variables if Google Picker is configured.
The runner builds for the target architecture (currently linux/amd64).
Ensure the host has space for both releases. The deployment user needs permission to load images.

Finally create the repository variable `AUTO_DEPLOY_ENABLED` with the exact value
`true`. From that moment, a successful push to `master` deploys the exact tested
commit. Pull requests only run verification.

## Failure and rollback behavior

The job serializes releases, prepares five revision-labelled images on the
runner and transfers them over the existing pinned SSH connection. The host
uses the [same live rollout](../docs/operations/deployment.md#оновлення-чинного-сервісу)
as the Windows entry point. The optional health URL sets the origin for both
`/health/live` and `/login`. A Docker lock excludes concurrent manual deployments.
Caddy switches to a warm pair before canonical containers are replaced.
The runner recovers with local image tags. The SSH script restores only the
checkout on failure. Inspect retained containers and the lock before retrying
if recovery was incomplete. Database migrations must remain backward-compatible.

To retry a release, open the `Verify and deploy` workflow in GitHub Actions and
run it manually from `master`. To deploy a previous commit deliberately, revert
the unwanted change on `master`; the resulting tested revert commit will deploy
normally.
