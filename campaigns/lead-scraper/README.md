# Lead Scraper - 3-Layer UK Business Discovery Tool

**Status:** Ready to test
**Date:** 2026-04-22

---

## Overview

A script-based lead discovery tool that finds UK local businesses WITHOUT websites. No LLM API credits needed for Stages 1-2!

```
Layer 1: Directory Scrape      → $0 (pure HTTP/cheerio)
Layer 2: Google Search      → $0 (pure HTTP/cheerio)  
Layer 3: Website Check     → $0 (pure HTTP)
─────────────────────────
Total (no LLM):          → $0 ✅
```

---

## Quick Start

```bash
cd /root/.openclaw/brain-local/campaigns/lead-scraper

# Layer 1: Directories only (10 UK directories, 5 pages each)
npm run layer1 -- --keyword bakery --location Derby

# Layer 2: Google search only
npm run layer2 -- --keyword "bakery Derby"

# Layer 3: Check websites (needs input file)
npm run layer3 -- --input results.json

# Full pipeline (all 3 layers)
npm run full -- --keyword bakery --location Derby
```

---

## Architecture

### Layer 1: Directory Scrape (10 Directories)
- 192.com
- Yell.com
- Cylex.co.uk
- Misterwhat.co.uk
- TouchLocal.com
- Scoot.co.uk
- FreeIndex.co.uk
- TheBestOf.co.uk
- UK Web Directories
- HotFrog UK

**Output:** Businesses with name, address, phone, source

### Layer 2: Google Search (20 Queries)
- "bakery Derby UK"
- "bakeries Derby"
- "local bakeries Derby"
- And 17 more location variants...

**Output:** Search results with snippets, URLs, addresses

### Layer 3: Website Qualification
- Generates potential URLs from business name
- Checks if website exists (HTTP HEAD request)
- Filters out businesses WITH websites

**Output:** Qualified leads WITHOUT websites

---

## Output Format (Brain REL Ready)

```json
[
  {
    "name": "Derby Pyclet Parlour",
    "address": "11 Sadler Gate, Derby DE1 2AZ",
    "phone": "07454 852686",
    "hasWebsite": false,
    "websiteUrl": null,
    "source": "192.com",
    "layer": 1,
    "scrapedAt": "2026-04-22T06:30:00.000Z"
  }
]
```

---

## Testing

```bash
# Test single directory
node index.js discover --keyword bakery --location Derby --max-pages 1

# Test with output
node index.js discover --keyword bakery --location Derby -o ./test-output.json
```

---

## Next Steps

1. **Test Layer 1** - Run on a small directory set first
2. **Verify output** - Check that businesses are correctly parsed
3. **Add Layer 3** - Website check integration
4. **Brain REL** - Store results in The Brain format

---

## Directory Structure

```
lead-scraper/
├── index.js              # Main CLI entry
├── package.json          # Scripts and dependencies
├── README.md            # This file
├── lib/
│   ├── directories.js    # Directory scrapers (10 UK directories)
│   ├── google.js       # Google search scraper
│   ├── qualify.js      # Website qualification check
│   └── utils.js       # Utility functions
└── output/            # Results directory
```

---

## TODO

- [ ] Test with actual run
- [ ] Verify parsed data quality
- [ ] Add more directories
- [ ] Integrate with Brain REL storage
- [ ] Add browser automation for JS-rendered pages

---

**Cost Analysis:** $0 for Layers 1-2, $0 for Layer 3 = **$0 total** ✅
(LLM only needed for enrichment/stories, not discovery)