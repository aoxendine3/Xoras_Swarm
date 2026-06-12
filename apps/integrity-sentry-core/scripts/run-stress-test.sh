#!/usr/bin/env bash
# XORAS Agent Stress Suite v2.0 — Execution Wrapper
# Correct path: /Users/ajoxendine68/Documents/GitHub/Active/integrity-sentry-core/scripts/run-stress-test.sh
# DO NOT write to /home/claude/ — that is a container path, not this machine.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(dirname "$SCRIPT_DIR")"
SUITE="$SCRIPT_DIR/agent-stress-suite.js"
LOG_FILE="/tmp/stress-test-full.log"
REPORT_FILE="/tmp/stress-test-report.md"

echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║         XORAS Agent Stress Suite v2.0 — XORAS Systems        ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""
echo "📍 Repo:   $REPO_ROOT"
echo "📋 Suite:  $SUITE"
echo "📝 Log:    $LOG_FILE"
echo "📄 Report: $REPORT_FILE"
echo ""

# Verify Node.js
if ! command -v node &> /dev/null; then
  echo "❌ ERROR: node not found. Install Node.js first."
  exit 1
fi

NODE_VERSION=$(node --version)
echo "✅ Node.js: $NODE_VERSION"
echo ""

# Clean up previous run artifacts
rm -f "$LOG_FILE" "$REPORT_FILE"
mkdir -p /tmp

echo "🚀 Launching orchestrator..."
echo "══════════════════════════════════════════════════════════════"
echo ""

# Run the suite
node "$SUITE"
EXIT_CODE=$?

echo ""
echo "══════════════════════════════════════════════════════════════"
echo ""

if [ -f "$REPORT_FILE" ]; then
  echo "📄 STRESS TEST REPORT:"
  echo "══════════════════════════════════════════════════════════════"
  cat "$REPORT_FILE"
  echo ""
  echo "══════════════════════════════════════════════════════════════"
else
  echo "⚠️  Report file not generated — check $LOG_FILE for errors"
fi

echo ""
echo "📁 Output files:"
echo "   Log:    $LOG_FILE"
echo "   Report: $REPORT_FILE"
echo ""

exit $EXIT_CODE
