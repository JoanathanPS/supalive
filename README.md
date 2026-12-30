# supalive

**Keep your free Supabase projects awake, backed up, and easy to fix.**

Supabase [pauses free projects](https://supabase.com/docs/guides/platform/free-project-pausing) that get too little database activity over 7 days. supalive makes a tiny write in each of your projects a few times a day, and GitHub emails you if one stops answering.

- **Free.** Runs on GitHub Actions, and on a Cloudflare Worker too if you want a second one.
- **Safe.** Uses only your public key. With it, the pings can only update one timestamp.
- **Many projects.** One list, one place.
- **Easy to check.** A small Chrome extension shows when each project was last pinged.
- **More than pings.** An optional command backs up projects, wakes paused ones, and checks your migrations against the live database.

> Supabase says a few database requests a day are *typically* enough. Nobody can promise it. Only a paid plan is never paused.

## Set it up in your browser (about 5 minutes)

**1. Make your own copy.** Click **Use this template → Create a new repository**, and choose **Private**. In a public copy, anyone can read your project names in the logs.

**2. Add the ping functions to each project.** In Supabase, open **SQL Editor**, paste [`sql/keepalive_ping.sql`](sql/keepalive_ping.sql) and run it.

**3. Add your projects.** In your new repo, go to **Settings → Secrets and variables → Actions → New repository secret**. Name it `PROJECTS`:

```json
[
  { "name": "my-app",  "url": "https://YOUR-REF.supabase.co",  "key": "sb_publishable_..." },
  { "name": "my-blog", "url": "https://OTHER-REF.supabase.co", "key": "sb_publishable_..." }
]
```

Find both values in Supabase under **Project Settings → API Keys** and **Data API**. Use the **publishable** key (or the old `anon` key). Never use a secret or `service_role` key.

**4. Test it.** Open **Actions → Keepalive → Run workflow**. You should see `OK my-app`.

That's it. It now runs 4 times a day.

## Or use the command

It does steps 2 and 3 for you, and looks after your projects. Works on Linux, and on Windows through WSL. macOS should work but hasn't been tried yet.

```bash
git clone https://github.com/JoanathanPS/supalive && cd supalive && ./install.sh
```

```bash
supalive login                          # saves a Supabase access token on your computer
supalive list                           # all your projects, and which are paused
supalive add my-app                     # shows the SQL, asks, installs it, tests it
gh repo create my-supalive --private --template JoanathanPS/supalive
supalive deploy github YOU/my-supalive  # sends your list there as the PROJECTS secret
```

Needs `curl`, `jq` and `node` 20+. Deploying to GitHub needs [`gh`](https://cli.github.com). Backups and migrations need Docker and the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) version 3.

| Command | What it does | Changes your project? |
|---|---|---|
| `supalive status my-app` | Health, size, tables without RLS, migrations | No |
| `supalive ping` | Pings every project on your list | Only the ping timestamp |
| `supalive backup my-app` | Saves schema and data to `~/supabase-backups` | No |
| `supalive sql my-app "select ..."` | Runs a read-only query | No |
| `supalive test my-app` | Rebuilds your migrations in Docker, compares with live | No |
| `supalive add my-app` | Installs the ping functions | Yes, asks first |
| `supalive migrate my-app` | Backs up, then applies pending migrations | Yes, asks first |
| `supalive sql my-app --write "..."` | Backs up, then changes data | Yes, asks first |
| `supalive restore my-app` | Wakes a paused project | Yes, asks first |

`test` and `migrate` need to know where your code is: `supalive link my-app ~/code/my-app`.

**Backups don't include** uploaded storage files, auth settings, API keys, Vault secrets or edge function code. They hold your users' data, so keep them private.

## See it all in Chrome (optional)

<img src="extension/screenshot.png" width="340" alt="The popup says 1 project is missing its pings, and lists three projects with the time of their last ping">

The extension only looks. GitHub does the pinging, so your projects stay awake with Chrome closed. The blocks show how many of the 7 days are left if the pings stopped.

1. Download this repo (**Code → Download ZIP**) and unzip it.
2. Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the `extension` folder.
3. Click the supalive icon, then **Add projects**.

It uses public keys, refuses secret ones, and keeps your list in your browser. It can't read any website you visit.

If a project says "Run the latest ping SQL", run [`keepalive_ping.sql`](sql/keepalive_ping.sql) there again. It's safe to repeat.

## Add the Cloudflare Worker (optional)

With both, the Worker writes every 6 hours, and GitHub checks once a day that the Worker is still running.

```bash
supalive deploy cloudflare
```

Then, in your GitHub copy, add the repository **variable** `USE_WORKER` with the value `true`.

## Use it with Claude Code (optional)

`install.sh` also links a [skill](skill/SKILL.md), so you can say "back up my-app" or "is anything paused?". The skill tells Claude to work in small, checked steps, and to leave every change for you to confirm.

## What gets installed in your database

[`keepalive_ping.sql`](sql/keepalive_ping.sql) adds a private `keepalive` schema with a one-row table, and two public functions that take no input:

- `keepalive_ping()` writes the current time, at most once every 5 minutes, so calling it a lot does nothing extra.
- `keepalive_status()` only reads that time. The Chrome extension uses it.

Supabase's Security Advisor will point out that they are public. That is on purpose.

To remove it, run [`uninstall.sql`](sql/uninstall.sql).

## If something fails

| Message | Likely reason |
|---|---|
| `HTTP 404` | The SQL isn't installed in that project |
| `HTTP 401` | Wrong or disabled key |
| `HTTP 540`, or could not connect | The project is paused: `supalive restore my-app`, or **Resume project** in the dashboard |
| `last write was ... hours ago` | The Cloudflare Worker stopped, or `USE_WORKER` is on without one |

## Contributing

Issues and pull requests are welcome. Run `npm test` first. The tests use a fake Supabase, so they need no account.

MIT licensed. Not affiliated with Supabase.
