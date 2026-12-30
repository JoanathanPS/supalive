# Privacy policy for the supalive Chrome extension

Last updated: 30 December 2026

**The extension has no server, no accounts, no ads and no analytics. Its developer never receives any of your data.**

## What it stores
The names, URLs and publishable (or anon) keys of the Supabase projects you add, and the address of your GitHub repo. They are stored only on your computer, in Chrome's local extension storage. They are not synced. The extension refuses Supabase secret and service_role keys.

## What it sends
When you open it, and about every 6 hours while Chrome is running, it asks each of your own Supabase projects when it was last pinged. That request goes straight to your project over HTTPS and contains that project's publishable key. Supabase handles it under [its own privacy policy](https://supabase.com/privacy).

When you click a copy button, the extension puts text on your clipboard. If you choose to paste your list into GitHub, GitHub handles it under its own privacy policy.

It does not read the websites you visit, and it does not sell or share data.

## Deleting your data
Click Remove next to a project, or uninstall the extension to delete everything it stored. A list you saved on GitHub stays there until you delete it.

## Questions
Open an issue at https://github.com/JoanathanPS/supalive/issues.
