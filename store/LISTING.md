# Chrome Web Store listing

Copy each part into the [Developer Dashboard](https://chrome.google.com/webstore/devconsole). The name and short description come from `extension/manifest.json`.

## Package

```bash
mkdir -p dist && git archive -o dist/supalive-extension.zip HEAD:extension
```

For every update, raise `version` in `extension/manifest.json`, commit, then run it again.

## Store listing tab

**Category:** Developer Tools
**Language:** English

**Description:**

> See at a glance which of your Supabase projects are awake, and set up free pings so they stay that way.
>
> Supabase pauses free projects that are quiet for about a week. supalive helps you set up your own GitHub repo to ping them a few times a day, and shows you that it is working.
>
> WHAT YOU SEE
> Every project is a little face: smiling when it is awake, sleepy when its pings have stopped, and asleep when it is probably paused. The icon shows a number when something needs you.
>
> EASY SETUP
> 1. Make your own copy of the free supalive repo on GitHub.
> 2. Add your projects. Links take you to the right Supabase page, and the extension checks that each one works.
> 3. Copy your list to GitHub with one click. GitHub does the pinging, even when Chrome is closed.
>
> PRIVATE
> Your list stays in your browser. It only uses publishable keys and refuses secret ones. It cannot read the websites you visit. No accounts, ads or tracking.
>
> GOOD TO KNOW
> You need a free GitHub account. Pings make a pause much less likely, but only a paid Supabase plan is never paused.
>
> Open source: https://github.com/JoanathanPS/supalive
> Not affiliated with, or endorsed by, Supabase or GitHub.

**Images:** icon `extension/icons/128.png`, screenshots `store/screenshot-1.png` to `screenshot-3.png` (1280×800), small promo tile `store/promo-440x280.png`

**Homepage URL:** https://github.com/JoanathanPS/supalive
**Support URL:** https://github.com/JoanathanPS/supalive/issues

## Privacy tab

**Single purpose:** Shows whether the user's own Supabase projects are awake, and guides them through setting up pings that keep them awake.

**Why `storage`:** Saves the list of projects the user adds (name, URL, publishable key) and the address of their GitHub repo on their computer, so they don't have to enter them each time.

**Why `alarms`:** Checks the user's projects about every 6 hours, so the icon can show a number when one is paused or its pings have stopped.

**Remote code:** No.

**Data usage:** tick **Authentication information**, because the user enters their projects' publishable keys. They are stored on the user's computer and sent only to the user's own Supabase projects. Tick nothing else, then tick all three certifications.

**Privacy policy URL:** https://github.com/JoanathanPS/supalive/blob/main/PRIVACY.md

## Distribution tab

Free, public, all regions.

## Test instructions tab

> The extension opens its setup page after installing. No login is needed to review it. To see a project's status, add any Supabase project URL with its publishable key. A project without our small SQL function shows "Awake, needs the setup SQL".
