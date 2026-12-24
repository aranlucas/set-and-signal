## Verify

After `pnpm install --frozen-lockfile`, run `pnpm verify` from the root (about a minute with warm caches).
See [CONTRIBUTING.md](CONTRIBUTING.md#checks) for Linux browser prerequisites. Live Convex sync, private media and Railway plans are not covered.

## Conventions

- **Scripts:** before adding a script file or a package script that runs one, try a flag of an existing tool, its config, a maintained plugin, a one-line package script, then a test in the existing runner. A custom script is only for repo-specific behavior: its first comment says which native option failed and why, it has a test, and the PR quotes that comment.
- **Libraries:** before hand-writing general-purpose code, use a maintained, typed library, preferring existing dependencies. A PR that adds a dependency says why; a PR that hand-writes covered functionality names the library and why it didn't fit. Use TanStack Query for web server state, React Hook Form with `valibot` for forms, and `chi` for Go routes.
- **Tests:** first state the behavior protected, a credible regression, and an independently justified expected result. Test contracts, not internals; don't repeat implementation logic in assertions or mocks. Never delete or weaken a failing test to make the suite pass.

## Data compatibility

- `opengym-api`, `opengym.db`, `gym_state_v1`, `opengym_plan`, `workset-state.json` and the OAuth scope `workset` protect existing deployments, data, exports and grants. Don't rename them, or change API payloads or route paths, without a compatibility and migration plan.
- Every training write must move `profiles.revision`, or devices keep their cached copy.
- Unknown export fields must survive typed Go mutations.
