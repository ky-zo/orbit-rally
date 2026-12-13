#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm run typecheck
node_modules/.bin/vite build --mode ios --outDir build/ios-web --emptyOutDir
if [[ -d ios/Web ]]; then rm -r ios/Web; fi
node ios/pack.mjs
(cd ios && xcodegen generate)
