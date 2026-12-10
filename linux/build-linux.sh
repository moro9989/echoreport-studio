#!/usr/bin/env bash
set -e
echo "Building EchoReport Studio (White-Label) for Linux (AppImage + .deb)..."
npm install --no-audit --no-fund
npm run build:linux
echo "Done! Find your .AppImage and .deb packages in linux/dist/"
