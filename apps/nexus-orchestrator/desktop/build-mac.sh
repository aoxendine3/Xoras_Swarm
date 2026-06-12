#!/bin/bash
set -e

# Get directories
DESKTOP_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
FRONTEND_DIR="${DESKTOP_DIR}/../frontend"

echo "=== Building React Native Expo Web Static Assets ==="
cd "${FRONTEND_DIR}"

# Export the Expo Web App to static files
echo "Running: npx expo export..."
npx expo export

echo "=== Export Completed. Static files saved in frontend/dist ==="

# Go back to desktop folder
cd "${DESKTOP_DIR}"

echo "=== Bundling Clickable macOS Desktop Application ==="
echo "Running: npm run pack..."
npm run pack

echo "=== Build Complete! ==="
echo "Your clickable macOS app is located in:"
echo "  ${DESKTOP_DIR}/dist/mac/NexusOrchestrator.app"
echo "  or ${DESKTOP_DIR}/dist/mac-arm64/NexusOrchestrator.app"
echo ""
echo "You can double click this app in Finder to run it!"
