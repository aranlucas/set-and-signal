# Changelog

## Unreleased

- Saving an edit, reconnecting and reopening the app no longer download the
  whole training history when this device already has the current copy.
- Logging a set stays instant however long the history is: the active workout is
  saved on its own instead of copying and comparing every past workout.
- Connecting an assistant now shows a consent page that names the client, where
  access will be sent and what it can do. The client receives an authorization
  code only after the signed-in user chooses Allow; Deny returns `access_denied`.
- Dynamic client registration accepts only redirect URIs that use HTTPS,
  loopback HTTP (`127.0.0.1`, `localhost` or `[::1]`) or a private-use app
  scheme, and authorization refuses stored redirect URIs outside those rules.
  Clients registered with any other redirect URI need to register again.
- MCP bearer challenges now tell clients when an access token needs replacing
  and when to request the existing `workset` scope. Clients with grants that
  omit `workset` need to authorize again with that scope.
- OAuth discovery now advertises only the scope used by `/mcp` in its protected
  resource metadata and declares issuer binding on authorization redirects.
- The rest timer now names the next set, with its load and the plates per side,
  on screen and in the notification that ends the rest. The unfinished workout
  still never leaves the device: the notification arrives without it and is
  completed there. It expires after five minutes instead of arriving hours late.

## Initial public release — 2026-08-30

- Introduced the Set & Signal identity and the Working Proof visual system while
  keeping the existing routes, storage keys, exports, and workout flows compatible.
- Kept exercise images and animations outside the source snapshot, with a pinned
  runtime CDN and explicit attribution guidance in [NOTICE.md](NOTICE.md).
- Stopped both rest and timed-work countdowns when a workout is discarded, so a
  cancelled session cannot keep sounding or completing in the background.
- Made muscle-load analytics ignore warm-up ramp sets and retain canonical muscle
  weights for custom exercises after they are deleted.
- Kept deleted custom exercises visible in history, Stats, and the home progress
  insight through their persisted snapshot metadata.
- Published from a reviewed source-only root commit under the public Go module
  `github.com/aranlucas/set-and-signal`; private legacy refs and media blobs were
  not carried into the public repository.

The upstream [GitLab project](https://gitlab.com/DuarteSantos8/opengym) remains a
separate Node/JavaScript implementation. Only behavior and publication-boundary
improvements that fit this repository's Go/TypeScript architecture were carried
across; no upstream routes or data model were copied wholesale.
