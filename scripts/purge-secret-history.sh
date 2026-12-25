#!/usr/bin/env bash
# Remove a leaked secret (e.g. the old default admin password) from EVERY commit of this repository.
# Usage:  scripts/purge-secret-history.sh '<the-leaked-secret>'
# 1) ROTATE the secret first (change the password in Supabase). Rewriting history does not un-leak it.
# 2) Run this on a fresh clone, review `git log`, then: git push --force --all && git push --force --tags
# 3) Ask GitHub support to purge cached views/forks if the repo was ever public; everyone else must re-clone.
set -euo pipefail
SECRET="${1:?usage: $0 <secret-string>}"
git diff --quiet && git diff --cached --quiet || { echo "Commit or stash your changes first"; exit 1; }
if command -v git-filter-repo >/dev/null 2>&1; then
  printf '%s==>***REMOVED***\n' "$SECRET" > /tmp/replace.txt
  git filter-repo --replace-text /tmp/replace.txt --force
else
  git filter-branch --force --tree-filter "grep -rIl --exclude-dir=.git --exclude-dir=node_modules -F '$SECRET' . 2>/dev/null | xargs -r sed -i 's/'\"$SECRET\"'/***REMOVED***/g'" --tag-name-filter cat -- --all
fi
git for-each-ref --format='%(refname)' refs/original/ | xargs -r -n1 git update-ref -d
git reflog expire --expire=now --all && git gc --prune=now --quiet
echo "Done. Verify with: git log -p --all -S'$SECRET' | head   (should print nothing)"
