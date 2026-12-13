#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm run typecheck
node_modules/.bin/vite build --mode ios --outDir ios/Web --emptyOutDir
(cd ios && xcodegen generate)
