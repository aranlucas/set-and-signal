# Railway infrastructure

[`railway.go`](railway.go) declares the production Set & Signal project: one
Railpack-built Go service and the persistent SQLite volume mounted at `/data`.
Railway-generated domains remain attached but are not managed by the IaC API.

The service and volume retain their original Railway resource addresses so the
declaration can adopt the existing deployment without recreating or detaching
its data. Those names are infrastructure identifiers, not product branding.

## Prerequisites

- The Go version in `.railway/go.mod`
- A current Railway CLI with Go IaC support (verified with 5.62.1)
- Access to the linked Railway project and its `production` environment

The declaration uses the [Railway Go SDK](https://github.com/railwayapp/railway-go-sdk)
in its own Go module. Install dependencies and check it:

```bash
cd .railway
go mod download
go test ./...
go vet ./...
cd ..
```

Always review a plan before applying it:

```bash
railway link
railway environment production
railway config plan
railway config apply
```

`OPENROUTER_API_KEY` uses `railway.Preserve()`: Railway retains the value already stored
in the environment and never writes it to this repository. Before applying the
file to a brand-new Railway project, create that optional variable or remove its
entry if AI suggestions should remain disabled.

The service's `build.watchPatterns` deploy every change except commits that only
touch `.github/workflows/` or the Dependabot config. Those commits, and empty
pushes, do not deploy automatically. Commits that also change app code, lockfiles,
docs or `.railway/` still deploy. To redeploy such a commit, use **Deploy Latest
Commit** in the Railway dashboard.

The generated `opengym2.up.railway.app` hostname is kept as a compatibility
boundary for OIDC callbacks, MCP resource identifiers and bookmarks. Add and verify a
custom domain before changing `domains`, `ORIGIN`, `PUBLIC_URL`, and the registered callback
together.

## GitHub Actions

[The Railway workflow](../.github/workflows/railway-config.yml) checks the Go
module and runs `railwayapp/config` with `command: plan` for pull requests that
change `.railway/`. After merge, it checks out the merge commit and runs the
action with `command: apply`.
Fork pull requests run the Go checks but skip authenticated plan and apply jobs.

Dependabot-triggered runs check the Go declaration and report that the plan
requires maintainer review. Auto-merge leaves Dependabot PRs that touch
`.railway/` or the Railway workflow open. After reviewing those changes, a
maintainer can open a same-repository PR from the reviewed commits to generate
the plan. Review the plan before merging so the merge can trigger apply with
the artifact for that PR's head commit.

Set the repository secret `RAILWAY_TOKEN` to a Railway project token scoped to
production. The workflow grants the permissions required by the
[Railway Config Action](https://github.com/railwayapp/config), including OIDC
for Railway bot comments when the Railway GitHub App is installed.

Go authoring is currently in beta; see the
[Railway IaC documentation](https://docs.railway.com/infrastructure-as-code).
