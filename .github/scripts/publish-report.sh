#!/usr/bin/env bash
# Builds the Allure report and pushes it to gh-pages.
#
# Runs of other branches push there too. When one gets in first, the push is rejected:
# rebuild on top of its report and try again, so neither report is lost.
# Run from the workspace root of a checkout whose credentials can push.
set -euo pipefail

git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'

for attempt in 1 2 3 4 5; do
  git worktree remove --force gh-pages 2>/dev/null || true
  rm -rf allure-history
  git fetch --depth 1 origin +gh-pages:refs/remotes/origin/gh-pages
  git worktree add --detach gh-pages origin/gh-pages

  # Plain Allure CLI on the runner's Java: the former Docker action pulled its image
  # from public.ecr.aws and failed the whole job when that answered 429.
  "$(dirname "$0")/allure-report.sh"

  git -C gh-pages rm -rqf .
  cp -r allure-history/. gh-pages/
  git -C gh-pages add -A
  git -C gh-pages commit -qm "deploy: ${GITHUB_SHA:?}"
  if git -C gh-pages push origin HEAD:gh-pages; then
    exit 0
  fi
  echo "gh-pages push failed (attempt $attempt)"
  sleep $((attempt * 2))
done

echo '::error::Could not push the test report to gh-pages'
exit 1
