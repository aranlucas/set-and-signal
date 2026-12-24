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

Check the declaration with `(cd .railway && go test ./... && go vet ./...)`.
Always review a plan before applying it:

```bash
railway link
railway environment production
railway config plan
railway config apply
```

`ZEROROUTER_API_KEY` uses `railway.Preserve()`: Railway retains the value already stored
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

[The Railway workflow](../.github/workflows/railway-config.yml) plans pull requests
that change `.railway/` and applies the plan after merge, so review the plan before
merging. It needs the repository secret `RAILWAY_TOKEN`, a project token scoped to
production. Fork pull requests skip the authenticated jobs.

Dependabot PRs that touch `.railway/` or the workflow get no plan and stay open. After
reviewing one, open a same-repository PR from its commits to generate the plan.
