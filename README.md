# Set & Signal

[![CI](https://github.com/aranlucas/set-and-signal/actions/workflows/ci.yml/badge.svg)](https://github.com/aranlucas/set-and-signal/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/aranlucas/set-and-signal)](LICENSE)

[Plan or log a workout](https://gym.lucasarango.space/)

![A barbell with orange plates below a rising line of light.](web/public/cover.jpg)

Set & Signal is a self-hostable workout planner and training log, built as a
React/Vite app embedded in a Go server. Hosted accounts use Convex for training
records and SQLite for identity and operations; guest and standalone mobile
training data stays on-device. An optional AI assistant and an OAuth-protected
MCP endpoint let assistant clients work with training data.

## Run locally

Use the Go version in `go.mod`, Node.js from `.node-version`, and pnpm from the
root `package.json`. The API needs a Convex deployment and a shared sign-in client.

1. `pnpm install --frozen-lockfile`
2. From `web`, run `pnpm exec convex dev` to link a deployment. It writes
   `VITE_CONVEX_URL` to ignored `web/.env.local`. Add the same value there as
   `CONVEX_URL`, and `PUBLIC_URL=https://set-and-signal.localhost`.
3. From the root, create the signing key and print its public JWKS:
   `DATA_DIR="$PWD/data" go run ./cmd/opengym-convex-key`
4. From `web`, use `pnpm exec convex env set` to set `AUTH_ISSUER` (exactly the
   API's `PUBLIC_URL`) and `AUTH_JWKS` (the printed value), then run
   `pnpm exec convex dev --once`.
5. In the [Auth operator](https://auth.lucasarango.space/account/operator),
   create a confidential web client: `client_secret_basic`, authorization code with
   PKCE, scopes `openid profile email`, callback
   `https://set-and-signal.localhost/api/auth/callback`. Save
   `SHARED_AUTH_CLIENT_ID` and `SHARED_AUTH_CLIENT_SECRET` in the `/set-and-signal`
   folder of Infisical. Without an Infisical login, put them in an ignored root
   `.env.local` and set `NO_INFISICAL=true` in the environment.
6. Run `pnpm dev` and open `https://set-and-signal.localhost`.

API data goes to `./data`. The first run of
[Portless](https://github.com/vercel-labs/portless) may ask for `sudo` to bind port
443 and trust a local certificate. Keep `.env.local` files and signing keys out of Git.

## Self-hosting

`.env.schema` lists every variable the API reads; `internal/config/config.go` has the
defaults. Keep `PUBLIC_URL` and `ORIGIN` equal to the public origin, and list admins'
shared Auth `sub` values in `ADMIN_SUBS`. Run `pnpm exec convex deploy` from `web`
before deploying an API or frontend change that depends on new functions. For
MCP, register `<PUBLIC_URL>/mcp` as a resource with the `workset` scope in shared Auth.
See the [Railway guide](.railway/README.md) for the existing infrastructure.

To keep data from a profile that predates shared sign-in, back up SQLite, stop
writes, and run [link-user.sql](docs/link-user.sql) before that person first signs
in. It rolls back until you change its final statement in a local copy. Never infer a link from email or display name.

A deployment operator controls the API, Convex project, and persistent volume.
The optional ZeroRouter feature sends selected prompts to that provider; review
[SECURITY.md](SECURITY.md) before exposing an instance to other users.

Contributor checks are in [CONTRIBUTING.md](CONTRIBUTING.md). Licensed under
[GNU AGPL v3 or later](LICENSE). Preserve the third-party attributions and
exercise-media restrictions in [NOTICE.md](NOTICE.md).
