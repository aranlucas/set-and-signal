# Shared sign-in

The Go service uses shared Better Auth for browser sign-in and bearer tokens.
The local signed cookie still supports logout and logout-all. The Convex signing
key still authorizes access to training records by their original local IDs.
MCP accepts bearer tokens only. Each token needs the shared issuer, a valid
RS256 signature and expiry, the exact resource audience, and the `workset` scope.

## Before merging

1. In [Auth operator](https://auth.aranlucas.workers.dev/account/operator), use **Create client** for a confidential web client per environment. Use `client_secret_basic` and request authorization code with PKCE and `openid profile email`. Use `https://opengym2.up.railway.app/api/auth/callback` in production and `https://set-and-signal.localhost/api/auth/callback` for Portless. Leave post-logout URLs empty. Both repositories target the same service and can reuse its client at cutover.
2. Set `SHARED_AUTH_CLIENT_ID` and `SHARED_AUTH_CLIENT_SECRET` on the Railway Go service and the corresponding local values in `web/.env.local`. Keep `PUBLIC_URL` and `ORIGIN` equal to the browser origin. Review both `ADMIN_UIDS` and `SELECT id FROM users WHERE admin = 1;` in SQLite. For each admin who should retain access, verify their mapping and add their shared Auth `sub` to comma-separated `ADMIN_SUBS`. An empty list grants no access. SQLite admin flags are ignored. Disabled users remain blocked.
3. Shared Auth decides who can sign in: nobody can sign up there without the Auth operator. The first shared sign-in creates an empty profile here, named after the Auth account. Later sign-ins use that profile, and disabling it blocks the person. For a missing user, the Auth operator runs `pnpm run create-user email@example.test "Display Name"` from the configured Auth checkout with remote D1 access, substitutes the person's details, and delivers the generated password privately. MCP clients need that first browser sign-in.
4. To keep the training data of a profile from before shared sign-in, link it before that person first signs in. Get the immutable Auth user ID from Auth and never infer a link from email or display name. Back up SQLite. With writes stopped, run [link-user.sql](link-user.sql) once per verified pair against the service database before cutover. Use the SQLite CLI with `.bail on`, `.parameter init`, `.parameter set @sub 'SHARED_ID'`, `.parameter set @uid 'LOCAL_ID'`, then `.read docs/link-user.sql`. The script previews the pair and rolls back. Check the IDs and resolve any uniqueness (conflicting mapping), foreign-key (missing user) or NOT NULL (empty IDs or subject already linked) errors before applying. To commit, create a local copy with `sed 's/^ROLLBACK;$/COMMIT;/' docs/link-user.sql > docs/link-user-apply.sql` and explicitly run `.read docs/link-user-apply.sql` with the same parameters. Delete the copy afterward. Replaying the same pair is safe. Old invite codes cannot create accounts.
5. Register the resource below in shared Auth. Include its identifier in `CONSENT_MCP_RESOURCES` and `workset` in the provider scopes and client registration defaults. MCP clients self-register and request explicit resource consent. For local MCP testing, register a separate resource with identifier `https://set-and-signal.localhost/mcp` and the same scopes and lifetime.

```ts
{
  identifier: "https://opengym2.up.railway.app/mcp",
  name: "Set & Signal",
  allowedScopes: ["openid", "email", "workset", "offline_access"],
  accessTokenTtl: 15 * 60,
}
```

## After merging

Railway’s plan for set-and-signal #118 deletes `opengym2-demo.RP_ID`. This is safe because the service no longer registers or verifies WebAuthn passkeys. Shared Auth manages its own relying party. Remove any remaining `INVITE_ONLY` setting. Public registration and local invite codes are gone.

First startup invalidates previous web sessions and drops local OAuth clients,
codes and refresh tokens. Reconnect MCP clients. Remove old sign-in apps and
`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`,
`GITHUB_CLIENT_SECRET`, `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`,
`APPLE_PRIVATE_KEY`, `RP_ID` and `ADMIN_UIDS` after confirming access. Retain the
volume, session secret, Convex keys, push credentials and service API keys.
