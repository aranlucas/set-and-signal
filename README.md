# Set & Signal

[![CI](https://github.com/aranlucas/set-and-signal/actions/workflows/ci.yml/badge.svg)](https://github.com/aranlucas/set-and-signal/actions/workflows/ci.yml)
[![Android](https://github.com/aranlucas/set-and-signal/actions/workflows/consolidated-apps.yml/badge.svg)](https://github.com/aranlucas/set-and-signal/actions/workflows/consolidated-apps.yml)
[![License](https://img.shields.io/github/license/aranlucas/set-and-signal)](LICENSE)

[Open the current production app](https://gym.lucasarango.space/) · [App](app/README.md) · [Garmin](https://github.com/aranlucas/garmin-mcp)

![A barbell with orange plates below a rising line of light.](app/public/cover.jpg)

Set & Signal is a self-hostable workout planner and training log. Plan sessions
on Android, iOS or web, record sets, review history, send
workouts to a Garmin watch, and ask an AI assistant about your training over MCP.

Train, Plan, History, Progress and Settings share their screens and workout
logic across Android, iOS and web. [Expo UI](https://docs.expo.dev/versions/latest/sdk/ui/)
provides the controls, using Jetpack Compose on Android, SwiftUI on iOS and
the universal components on web. New profiles open in graphite with warm
orange accents. Change the theme under **Settings → Appearance**.

## Training

- **Train** opens on your next StrongLifts 5×5 workout. Tap a weight to change
  it, start A or B, then tap a set to log five reps. Tap again to correct the
  count. **Quick log** keeps all three lifts in view.
- **Schedule** lets you pick regular 5×5 days. Tap a date under **This week**
  to adjust just that day. A missed day leaves the same workout up next.
  Finishing a 5×5 session advances the A/B rotation.
- **Plan → New routine** supports strength sets, timed work and cardio.
  Choose repeat days, search the exercise library or add your own exercise.
  **Options** controls progression and exercise order. Choose **Pair with previous**
  for a superset. The rest timer starts after the last exercise of each round.
  You can also customize a copy of A or B without changing the original.
- Scheduled sessions appear on **Train**. A custom workout keeps logged
  sets, notes and a running rest timer on this device until you finish it.
  **Detailed view** lets you adjust individual sets.

The three platforms use the same planner in `app/src/planner`. Existing browser links
and guest records still work. Guest plans stay on the device. Sign in with the
same account to sync plans and use Plan → Your training account to import device history.
Browser storage is subject to the site's quota. Export a JSON backup before
clearing site data. Keep the tab open for browser rest alerts.

The [Garmin connector](https://github.com/aranlucas/garmin-mcp) deploys independently
at `https://garmin.lucasarango.space/mcp`. Test calendar writes only with mocks.

## Planning with AI

Open **Plan with AI** from Train or Plan. Choose one workout or a weekly plan,
pick days and describe your goal, time and equipment. Weekly drafts start with
your chosen 5×5 days or the repeat days of the routine you’re adapting.

- **In app** requires a signed-in account and `ZEROROUTER_API_KEY` on the server.
  Generating a draft sends your request, exercise options, unit and any selected
  reference routine to ZeroRouter. **Use recent sets** also sends the exercises
  and logged sets from up to eight recent workouts. ZeroRouter retains prompts
  and replies for about 14 days.
- **MCP assistant** shows the server's `/mcp` address and a prompt you can
  copy or share. Connect your assistant to the same account. It can use
  `search_exercises` and `preview_program` with its own model, even if the
  server has no AI key. The `get_routines` tool includes units, scheduled sessions
  and the 5×5 rotation. Use `get_today` for rest days and date overrides.
  Paste the preview's `sanitized` JSON into the app.
  The connected assistant has its own data and retention policies.

Review the targets, loads and days before saving. **Save plan** adds new
routines and scheduled slots, preserving existing sessions and one-off date
overrides. A single workout also offers **Save & start workout**.

The authenticated `POST /api/ai/program` endpoint and read-only MCP tool
`draft_program` accept the same request. For example, the following asks for
Monday and Thursday. Omit `days` for a single workout. Both return a draft
without writing it. When applying a plan directly through MCP, preview the
entire desired week first. A `week` supplied to `set_program` replaces the
weekly schedule. Pass the preview revision as `expectedRevision`.

```json
{
  "prompt": "Two full-body sessions with dumbbells, 35 minutes each.",
  "days": [1, 4],
  "includeHistory": false
}
```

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
