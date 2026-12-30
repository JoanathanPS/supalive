#!/usr/bin/env bash
# Links the supalive command, and the Claude Code skill if you use Claude Code.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
link() { # never overwrites something that is not already a link
  if [ -e "$2" ] && [ ! -L "$2" ]; then echo "$2 exists and is not a link, move it first" >&2; exit 1; fi
  mkdir -p "$(dirname "$2")"; ln -sfn "$1" "$2"; echo "linked $2"
}
link "$here/bin/supalive" "$HOME/.local/bin/supalive"
[ ! -d "$HOME/.claude" ] || link "$here/skill" "$HOME/.claude/skills/supalive"
for c in curl jq node; do command -v "$c" >/dev/null || echo "missing: $c (needed)"; done
for c in supabase docker; do command -v "$c" >/dev/null || echo "missing: $c (only for backup, test and migrate)"; done
case ":$PATH:" in *":$HOME/.local/bin:"*) ;; *) echo "Add ~/.local/bin to your PATH to run supalive from anywhere.";; esac
echo "Next: supalive login"
