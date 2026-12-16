#!/usr/bin/env bash
set -euo pipefail
# Test the same review files without publishing them or using a customer login.
npm ci --no-audit --no-fund
npm run build
node scripts/prepare-gravity-production-candidate.cjs
node scripts/prepare-gravity-private-review.cjs
if [[ "$1" == catalog ]]; then
  node scripts/check-gravity-private-previews.cjs
else
  npm install --no-save --no-package-lock playwright-core@1.56.1
  CHROME_BIN=$(command -v google-chrome || command -v chromium)
  export CHROME_BIN
fi
export GRAVITY_READER_LOCAL=1
node scripts/serve-playwright.cjs &
server=$!
trap 'kill "$server"' EXIT
curl -fsS --retry 5 --retry-connrefused http://127.0.0.1:8765/book-reader -o /dev/null
case "$1" in
  catalog) node scripts/test-gravity-book-reader-live.cjs ;;
  browser) node scripts/test-gravity-book-reader-browser.cjs ;;
  transport)
    node scripts/test-gravity-reader-transport-browser.cjs
    node scripts/test-gravity-reader-continuity-browser.cjs ;;
  *) echo "Unknown reader test" >&2; exit 2 ;;
esac
