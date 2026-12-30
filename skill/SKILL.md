---
name: supalive
description: Manage the user's hosted Supabase projects with the supalive command. Use for paused projects, keeping free projects awake, backups, restores, read-only SQL on a live project, checking that migrations match the live schema, and applying migrations safely.
---

# supalive

Everything goes through `supalive`. Run it alone to see its commands.

## Rules
- Never print, log or commit the access token, keys, passwords or connection strings. The token is in `~/.config/supalive/env`; `supalive` loads it for single calls. Don't read, `source` or echo that file.
- Never run `db reset` on a remote database. Never delete a project.
- Dropping or truncating tables, or deleting data, needs its own separate yes from the user.
- One project at a time. Say the project name and ref before acting.
- Never change a live schema outside a migration file.
- `add`, `deploy`, `migrate`, `restore` and `sql --write` ask their questions at a terminal, on purpose. Give the user the command to run. Don't work around the question.
- Check the current Supabase docs instead of guessing. CLI v3 targets the local stack unless `--remote` is given.

## Changing a database
1. `supalive backup <project>`
2. Add `supabase/migrations/<UTC yyyymmddhhmmss>_<name>.sql` in the project's repo. Never edit an applied file. Include explicit `grant` and `revoke` lines, because Supabase may give `anon` and `authenticated` wide defaults on new objects.
3. `supalive test <project>` replays the repo in local Docker and shows the difference from live. Only the intended change may appear. Also test the behaviour as `anon` and as a signed-in user.
4. Show the user the SQL and the target, and wait for a yes.
5. The user runs `supalive migrate <project>`. It backs up, shows what will run, and needs the project name typed.
6. `supalive test <project>` must now say MATCH. Check that the app still works.

If `migrate` says a project needs a baseline, its repo and live history disagree. Don't push. Compare them with `supalive test`, then plan the baseline with the user.

## Backups
- They go to `~/supabase-backups/<project>/<time>/`. Not included: storage files, auth settings, API keys, Vault secrets, edge function code.
- To restore into an empty database, in one transaction: `roles.sql`, `schema.sql`, `managed.sql`, `SET session_replication_role = replica`, `data.sql`. Then `cron.sql` if there is one: its jobs start running at once, so not in a local test. Compare with `row-counts.json`.
- `supalive restore <project>` wakes a paused project. Supabase allows this for 1 year after the pause.

## Security checks
- Supabase's own scan: `supabase db advisors`, or the Security Advisor in the dashboard.
- `keepalive_ping` and `keepalive_status` being callable by `anon` is expected.
- Revoking from `anon` alone does nothing if `PUBLIC` still has the right. Check with `has_function_privilege('anon', ...)`.

## Keeping projects awake
- `supalive add <project>`, then `supalive deploy github <owner/repo>` or `supalive deploy cloudflare`. Deploying replaces the whole list there.
- Only publishable or anon keys belong in the list, never a secret or service_role key.
- The Chrome extension in `extension/` only shows status, through `keepalive_status()`. Never make it ping.
- No ping is guaranteed to prevent a pause. Only a paid plan is.
