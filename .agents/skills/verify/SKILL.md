---
name: verify
description: Verify Set & Signal by running the real Go API, the built web app and a local Convex backend, then driving the MCP tools and the signed-in web app. Use after changes to internal/, cmd/, web/src or web/convex. Skip for docs, translations text only, or .railway.
---

# Verify Set & Signal

Needs Go, `pnpm install --frozen-lockfile`, `jq` and `sqlite3`. `pnpm verify` is the check command; it covers demo mode only. This skill runs the hosted stack, with no accounts:

- Convex runs locally, from a copy of `web/convex` in a temp folder. Never run it in `web/`: that would replace the deployment in `web/.env.local`.
- `TestVerifyServe` in `cmd/opengym-api/verify_test.go` calls the server's real `run()`. Only the shared sign-in service is faked.

Ports 3210, 3211 and 8795 must be free. Use one shell, from the repo root. The first command downloads the Convex backend (about 170 MB).

## Launch

```sh
D=$(mktemp -d); B=http://127.0.0.1:8795
mkdir -p $D/data $D/web; cp -R web/convex web/convex.json web/package.json $D/web/
ln -s "$PWD/web/node_modules" "$PWD/web/src" $D/web/
cvx() { (cd $D/web && env -u CONVEX_DEPLOYMENT HOME=$D CONVEX_AGENT_MODE=anonymous npx convex "$@"); }
cvx dev --once > $D/convex-setup.log 2>&1
cvx env set AUTH_ISSUER $B
cvx env set AUTH_JWKS "$(DATA_DIR=$D/data go run ./cmd/opengym-convex-key)"
(cd $D/web && exec env -u CONVEX_DEPLOYMENT HOME=$D CONVEX_AGENT_MODE=anonymous node node_modules/convex/bin/main.js dev > $D/convex.log 2>&1) & CONVEX=$!
until grep -q 'functions ready' $D/convex.log; do sleep 1; done
pnpm --dir web build
```

`$D/convex-setup.log` ends with a missing `AUTH_ISSUER` error. That is expected: the next lines set it. Then start the API and add two users:

```sh
go test -c -o $D/api.test ./cmd/opengym-api
env -i PATH="$PATH" HOME=$D VERIFY_SERVE=1 PORT=8795 PUBLIC_URL=$B ORIGIN=$B DATA_DIR=$D/data CONVEX_URL=http://127.0.0.1:3210 \
  WEB_DIST=$PWD/web/dist ADMIN_SUBS=alice SHARED_AUTH_CLIENT_ID=web SHARED_AUTH_CLIENT_SECRET=local \
  $D/api.test -test.run TestVerifyServe -test.timeout 0 > $D/api.log 2>&1 & API=$!
curl -s --retry 20 --retry-delay 1 --retry-all-errors --fail $B/api/health
for u in alice bob; do sqlite3 $D/data/opengym.db "INSERT INTO users(id,name,created) VALUES('$u-id','$u',datetime('now')); INSERT INTO oidc_identities(provider,subject,user_id,created) VALUES('shared','$u','$u-id',datetime('now'));"; done
as() { local t; t=$(<$D/data/$1.token); shift; npx -y @modelcontextprotocol/inspector@2.20.0 --cli $B/mcp --stored-auth-only --format json -q --header "Authorization: Bearer $t" "$@"; }
call() { local u=$1 n=$2; shift 2; as $u --method tools/call --tool-name $n --tool-args-json "$1"; echo "exit $?"; }
login() { rm -f $D/jar; S=$(curl -s -c $D/jar -o /dev/null -w '%{redirect_url}' $B/api/auth/login | grep -oE 'state=[0-9a-f]+'); curl -s -b $D/jar -c $D/jar -o /dev/null -w '%{http_code}\n' "$B/api/auth/callback?code=$1&$S"; }
pw() { (cd $D && npx -y @playwright/cli@latest -s=signal "$@"); }
```

Ready when `/api/health` prints `{"ok":true,"users":0}`. Read `$D/api.log` if it does not.

## Drive the tools

```sh
npx -y @modelcontextprotocol/inspector@2.20.0 --cli $B/mcp --stored-auth-only --format json --method tools/list; echo "exit $?"
as alice --method tools/list --strict 2>/dev/null | jq '.result.tools | length'
call alice log_bodyweight '{"w":80.5,"d":"2026-12-20"}'
call alice get_bodyweight '{}'
call bob get_bodyweight '{}'
call alice log_bodyweight '{"w":-5}'
P='{"routines":[{"id":"push","name":"Push <b>A</b>","ex":[{"id":"0025","sets":3,"reps":8}]}],"week":{"0":[{"routineId":"push"}]}}'
REV=$(as alice --method tools/call --tool-name preview_program --tool-args-json "$P" | jq .result.structuredContent.revision)
G=$(jq -c --argjson r $REV '.expectedRevision=$r' <<<"$P")
call alice set_program "$G"
call alice set_program "$G"
call alice log_exercise_sets '{"exerciseId":"0025","d":"2026-12-20","sets":[{"w":0,"r":8,"done":true}]}'
```

Expect exit **3** without a token, 19 tools, then 0 with the weight for alice and an empty list for bob. The negative weight exits 5. The first `set_program` exits 0. The second exits 5 with `revision conflict`: a stale write must never win. Zero weight on a loaded lift exits 5.

## Drive the web app

```sh
login carol; login alice
pw open about:blank
pw cookie-set gymsid "$(awk '/gymsid/{print $7}' $D/jar)" --domain=127.0.0.1 --httpOnly
pw goto "$B/#/plan"; pw find 'Push <b>A</b>'
pw goto "$B/#/home/bodyweight"
pw click "getByRole('button', { name: '+1', exact: true })"
pw click "getByRole('button', { name: 'Save', exact: true })"
pw screenshot --filename=weight.png; pw console
sleep 2; call alice get_bodyweight '{}'
curl -s -b $D/jar -o /dev/null -w '%{http_code}\n' $B/api/admin/users
login bob; curl -s -b $D/jar -w ' %{http_code}\n' $B/api/admin/users
```

Expect 403 for carol (no linked account) and 303 for alice. The plan shows the MCP program with the tags as plain text. The weight saved in the browser comes back over MCP as `81.5`. Alice is an admin (200); bob gets `forbidden` 403. Look at the screenshot, and take one at 390x844 for a UI change (`pw resize 390 844`).

With a page open, a tool write must appear in it without a reload, and stopping the backend (`pkill -f "${D:?}/.cache/convex"`) must leave the page usable: save a weight, and the page keeps it and says `Offline · changes saved on this device`.

## Clean up

```sh
pw close; kill $API $CONVEX; pkill -f "${D:?}/.cache/convex"; sleep 2; lsof -nP -iTCP:3210 -iTCP:8795 -sTCP:LISTEN; rm -rf "$D"
```

`kill $CONVEX` stops only the CLI; `pkill` stops the backend it started. `lsof` must print nothing.

## Report

Give each command with its exit code or page text, what you broke, and any error in the logs. Say that sign-in was faked and Convex was local. `next_workout_suggestion` needs an OpenRouter key and push needs a real subscription: report both as not checked.
