#!/bin/sh
# Publish only the committed branch. Never update or change visibility on an existing repo.
set -eu
cd "$(dirname "$0")/.."
command -v git >/dev/null || { echo 'Install Git first.' >&2; exit 1; }
command -v gh >/dev/null || { echo 'Install GitHub CLI first. On macOS, run brew install gh.' >&2; exit 1; }
gh auth status --hostname github.com >/dev/null 2>&1 || gh auth login --hostname github.com --git-protocol https --web
owner=$(gh api --hostname github.com user -q .login)
repo="$owner/unrattle"
if [ -d .git ]; then
    git rev-parse --verify refs/heads/main >/dev/null
    if [ -n "$(git status --porcelain)" ]; then
        echo 'Commit or set aside pending edits before publishing.' >&2
        exit 1
    fi
elif [ -f unrattle.bundle ]; then
    git init -b main
    git fetch ./unrattle.bundle refs/heads/main
    git reset --mixed FETCH_HEAD
    if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
        echo 'The source differs from the bundled commit. Review git status before publishing.' >&2
        exit 1
    fi
else
    echo 'Run this from the Unrattle Git checkout or its original release ZIP.' >&2
    exit 1
fi
export GH_HOST=github.com
gh repo create "$repo" --private --description 'Unrattle · Free learning platform, NLP intent advisor, no-code builder & CLI for Anthropic’s Rattle (maintained by AaronS / A-Singh15)'
actual=$(gh repo view "$repo" --json visibility --jq .visibility)
if [ "$actual" != PRIVATE ]; then echo 'Private visibility was not confirmed. Nothing was pushed.' >&2; exit 1; fi
url="https://github.com/$repo.git"
git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push "$url" refs/heads/main:refs/heads/main
remote=$(gh api "repos/$repo/commits/main" -q .sha)
test "$remote" = "$(git rev-parse refs/heads/main)"
printf 'Private repository verified: https://github.com/%s\n' "$repo"
