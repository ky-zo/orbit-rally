#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
npm run typecheck
node_modules/.bin/vite build --mode ios --outDir build/ios-web --emptyOutDir
rm -rf ios/Web
node ios/pack.mjs
(cd ios && xcodegen generate)
