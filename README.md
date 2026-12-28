# Set & Signal

[![CI](https://github.com/aranlucas/set-and-signal/actions/workflows/ci.yml/badge.svg)](https://github.com/aranlucas/set-and-signal/actions/workflows/ci.yml)
[![Android](https://github.com/aranlucas/set-and-signal/actions/workflows/consolidated-apps.yml/badge.svg)](https://github.com/aranlucas/set-and-signal/actions/workflows/consolidated-apps.yml)
[![License](https://img.shields.io/github/license/aranlucas/set-and-signal)](LICENSE)

[Open the current production app](https://gym.lucasarango.space/) · [App](app/README.md) · [Garmin](https://github.com/aranlucas/garmin-mcp)

![A barbell with orange plates below a rising line of light.](app/public/cover.jpg)

Set & Signal is a self-hostable workout planner and training log. Plan sessions
on Android, iOS or web, record sets, review history, send
workouts to a Garmin watch, and ask an AI assistant about your training over MCP.

Android, iOS and web use the same React Native app. Train, Plan,
History, Progress and Settings share their screens and workout logic in
`app/src`. Expo supplies Android controls. The browser uses React Native
Web controls and SQLite through `app/src/native`. On any platform choose
**Quick log** to record a 5×5 set, tap again to edit reps, or use **Detailed view**
for weights and tools.

Open **Plan** to build routines, adapt sessions to available equipment and time,
schedule workouts, record sets, or track measurements and recovery. All three platforms
use the React Native screens in `app/src/planner`. Existing browser links
and guest records still work. Guest plans stay on the device. Sign in with the
same account to sync plans and use Plan → Your training account to import device history.
Browser storage is subject to the site's quota. Export a JSON backup before
clearing site data. Keep the tab open for browser rest alerts.

The [Garmin connector](https://github.com/aranlucas/garmin-mcp) deploys independently
at `https://garmin.lucasarango.space/mcp`. Test calendar writes only with mocks.

## Run locally

Requires Go 1.27+, Node.js 24+ and pnpm 12+. The API needs a Convex deployment and a
shared sign-in client.

1. `pnpm install --frozen-lockfile`
2. From `app`, run `pnpm exec convex dev` to link a deployment. It writes
   `VITE_CONVEX_URL` to ignored `app/.env.local`. Add the same value there as
   `CONVEX_URL`, and set `PUBLIC_URL` there to `https://set-and-signal.localhost`.
3. From the root, create the signing key and print its public JWKS:
   `DATA_DIR="$PWD/data" go run ./cmd/opengym-convex-key`
4. From `app`, use `pnpm exec convex env set` to set `AUTH_ISSUER` (exactly the
   API's `PUBLIC_URL`) and `AUTH_JWKS` (the printed value), then run
   `pnpm exec convex dev --once`.
5. In the [Auth operator](https://auth.lucasarango.space/account/operator),
   create a confidential web client: `client_secret_basic`, authorization code with
   PKCE, scopes `openid profile email`, callback
   `https://set-and-signal.localhost/api/auth/callback`. Save
   `SHARED_AUTH_CLIENT_ID` and `SHARED_AUTH_CLIENT_SECRET` in the `/set-and-signal`
   folder of Infisical.
6. Run `pnpm dev` and open `https://set-and-signal.localhost`.

API data goes to `./data`. The first run of
[Portless](https://github.com/vercel-labs/portless) may ask for `sudo` to bind port
443 and trust a local certificate. `pnpm dev:api` runs under `varlock`: [.env.schema](.env.schema) loads the API's secrets from the `/set-and-signal` folder of our Infisical and its Convex settings from `app/.env.local`. Without Infisical access, set `NO_INFISICAL=true` and put the values in an ignored root `.env.local`. Keep `app/.env.local`, signing keys and provider
credentials out of Git. Run `pnpm --dir app android` or `pnpm --dir app ios` to build and launch a native app.

A first verified browser sign-in creates a profile. To retain an existing profile,
back up SQLite, stop writes, and run [link-user.sql](docs/link-user.sql) for the
verified subject and local ID before first sign-in. Never link by email or display name.

Run `pnpm check` before a pull request; see [CONTRIBUTING.md](CONTRIBUTING.md).

## Configuration

`.env.example` lists every variable the Go API reads. In production, `PUBLIC_URL` and
`ORIGIN` must be the reachable HTTPS browser origin, `DATA_DIR` must be persistent, and
`ADMIN_SUBS` lists admins' shared Auth user IDs. `ZEROROUTER_API_KEY` turns on optional
AI planning; ZeroRouter keeps prompts and replies about 14 days. See the
[Railway guide](.railway/README.md) for deployment. Run `pnpm exec convex deploy` from
`app` before deploying an API or frontend change that depends on new functions.

## Licence and privacy

Licensed under the [GNU AGPL v3 or later](LICENSE). Attribution is in
[NOTICE.md](NOTICE.md) and imported source revisions in
[PROVENANCE.json](PROVENANCE.json). Report vulnerabilities as described in
[SECURITY.md](SECURITY.md).

Training records are scoped to each account, but whoever operates a deployment
controls the API, the Convex project and the data volume. Review `SECURITY.md`
before exposing an instance to other users.
