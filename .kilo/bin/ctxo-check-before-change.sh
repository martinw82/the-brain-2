#!/bin/bash
# Ctxo Pre-Change Impact Analysis Tool
# Usage: .kilo/bin/ctxo-check-before-change.sh <symbolId>
# Example: .kilo/bin/ctxo-check-before-change.sh "src/utils/tasksMdSync.js::syncTasksToMd"

if [ $# -eq 0 ]; then
    echo "Usage: $0 <symbolId>"
    echo "Example: $0 \"src/utils/tasksMdSync.js::syncTasksToMd\""
    exit 1
fi

SYMBOL_ID="$1"
echo "🔍 Analyzing impact of changing: $SYMBOL_ID"
echo "========================================"

echo ""
echo "📈 BLAST RADIUS (what will break):"
echo "-----------------------------------"
ctxo_get_blast_radius --symbolId "$SYMBOL_ID"

echo ""
echo "🔗 REVERSE DEPENDENCIES (who uses this):"
echo "-----------------------------------------"
ctxo_find_importers --symbolId "$SYMBOL_ID"

echo ""
echo "📋 CONTEXT FOR CHANGE:"
echo "----------------------"
ctxo_get_context_for_task --symbolId "$SYMBOL_ID" --taskType "fix"

echo ""
echo "⚠️  CHECK CODE_ATLAS.md for current feature mappings!"
echo "💡 Update CODE_ATLAS.md if this change affects documented features."