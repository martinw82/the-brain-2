#!/bin/bash
# Test runner for lead-scraper
# Usage: bash test.sh

cd /root/.openclaw/brain-local/campaigns/lead-scraper

echo "🎯 Lead Scraper - Testing Layer 1 (1 page)"
mkdir -p output

node index.js discover --keyword bakery --location Derby --max-pages 1 2>&1 | tee output/test-log.txt

echo ""
echo "✅ Test complete. Check output/test-log.txt"