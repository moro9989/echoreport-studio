#!/usr/bin/env bash
set -e
echo "Building EchoReport Studio (White-Label) for macOS (Apple Silicon + Intel)..."
npm install --no-audit --no-fund
npm run build:mac
echo "Done! Find your .dmg and .zip installers in macos/dist/"
