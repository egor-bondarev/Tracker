#!/usr/bin/env bash
# Builds the Allure report with history for GitHub Pages.
#
# Does what simple-elf/allure-report-action did, without its Docker image (pulled
# from public.ecr.aws, which started answering 429 and failing the whole job):
#   gh-pages/            current gh-pages checkout (may be empty)
#   allure-results/      results of this run
#   -> allure-history/   site to publish: <run number>/ per report, the newest
#                        KEEP_REPORTS of them, last-history/ and an index.html
#                        redirect to the newest report.
# Needs Java on PATH. Run from the workspace root.
set -euo pipefail

ALLURE_VERSION="${ALLURE_VERSION:-2.44.0}"
KEEP_REPORTS="${KEEP_REPORTS:-20}"
RUN_NUMBER="${GITHUB_RUN_NUMBER:?}"
REPOSITORY="${GITHUB_REPOSITORY:?}"
SITE="https://${GITHUB_REPOSITORY_OWNER:?}.github.io/${REPOSITORY#*/}"
TOOLS="${RUNNER_TEMP:-$(mktemp -d)}"

allure="$TOOLS/allure-$ALLURE_VERSION/bin/allure"
if [[ ! -x "$allure" ]]; then
  curl -fsSL --retry 3 -o "$TOOLS/allure.tgz" \
    "https://repo.maven.apache.org/maven2/io/qameta/allure/allure-commandline/$ALLURE_VERSION/allure-commandline-$ALLURE_VERSION.tgz"
  tar -xzf "$TOOLS/allure.tgz" -C "$TOOLS"
fi

mkdir -p gh-pages allure-results allure-history
cp -r gh-pages/. allure-history/
rm -rf allure-history/.git

# Keep the newest KEEP_REPORTS - 1 old reports; this run adds one more.
reports=$(ls allure-history | grep -E '^[0-9]+$' | sort -n || true)
drop=$(( $(grep -c . <<<"$reports" || true) - (KEEP_REPORTS - 1) ))
if (( drop > 0 )); then
  head -n "$drop" <<<"$reports" | while read -r old; do rm -rf "allure-history/$old"; done
fi

# Trend charts continue from the previous report.
if [[ -d gh-pages/last-history ]]; then
  mkdir -p allure-results/history
  cp -r gh-pages/last-history/. allure-results/history/
fi

cat > allure-results/executor.json <<JSON
{"name": "GitHub Actions", "type": "github", "reportName": "Allure Report with history",
 "url": "$SITE", "reportUrl": "$SITE/$RUN_NUMBER",
 "buildUrl": "${GITHUB_SERVER_URL:-https://github.com}/$REPOSITORY/actions/runs/${GITHUB_RUN_ID:-0}",
 "buildName": "GitHub Actions Run #${GITHUB_RUN_ID:-0}", "buildOrder": "$RUN_NUMBER"}
JSON

"$allure" generate --clean allure-results -o allure-report

rm -rf "allure-history/$RUN_NUMBER" allure-history/last-history
cp -r allure-report/. "allure-history/$RUN_NUMBER"
mkdir -p allure-history/last-history
cp -r allure-report/history/. allure-history/last-history/
cat > allure-history/index.html <<HTML
<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="refresh" content="0; URL=$SITE/$RUN_NUMBER/index.html">
<meta http-equiv="Pragma" content="no-cache"><meta http-equiv="Expires" content="0">
HTML
echo "Allure report for run $RUN_NUMBER: $SITE/$RUN_NUMBER/"
