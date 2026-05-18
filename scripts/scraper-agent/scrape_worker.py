#!/usr/bin/env python3
"""
scrape_worker.py — Brain Worker Scraper Agent
=============================================
Runs on Box A (Alibaba). Receives scraping jobs from the Brain via spine-worker.
Reads job config from environment variables, runs the Thomson Local scraper,
and reports results back via stdout.

Environment Variables (set by spine-worker from job payload):
    WORKFLOW_INSTANCE_ID  — Brain workflow instance tracking this batch
    PROJECT_ID            — Brain project ID (local-lead-gen)
    BUSINESS_TYPE         — e.g. plumbers, electricians, builders
    LOCATION              — e.g. Birmingham, Coventry, Solihull
    SOURCES               — comma-separated: thomson,yell (default: thomson)
    MAX_PER_SOURCE        — max results per source (default: 30)
    CHECK_WEBSITES        — true/false (default: false)
    SCRAPER_DIR           — path to Scraper.py directory (default: ./scrapers)

Output (stdout JSON on success):
    {
      "status": "completed",
      "output_files": ["output/2026-05-18-birmingham-plumbers.csv", ...],
      "lead_count": 24,
      "workflow_instance_id": "wi-12345",
      "leads_created": ["brain://project/local-lead-gen/lead/...", ...]
    }
"""

import os, sys, json, subprocess, tempfile, re
from pathlib import Path
from datetime import date
from urllib.parse import urlparse

# ── Configuration ──────────────────────────────────────────────────────

WORKFLOW_INSTANCE_ID = os.environ.get("WORKFLOW_INSTANCE_ID", "")
PROJECT_ID = os.environ.get("PROJECT_ID", "local-lead-gen")
BUSINESS_TYPE = os.environ.get("BUSINESS_TYPE", "")
LOCATION = os.environ.get("LOCATION", "")
SOURCES = os.environ.get("SOURCES", "thomson")
MAX_PER_SOURCE = int(os.environ.get("MAX_PER_SOURCE", "30"))
CHECK_WEBSITES = os.environ.get("CHECK_WEBSITES", "false").lower() == "true"
SCRAPER_DIR = Path(os.environ.get("SCRAPER_DIR", "./scrapers"))

SPINE_API_URL = os.environ.get("SPINE_API_URL", "http://145.241.200.156:3100")
SPINE_AUTH_TOKEN = os.environ.get("SPINE_AUTH_TOKEN", "")


def log(msg):
    print(f"[scrape_worker] {msg}", file=sys.stderr)


def validate_config():
    """Check we have everything we need to run."""
    errors = []
    if not BUSINESS_TYPE:
        errors.append("BUSINESS_TYPE is required")
    if not LOCATION:
        errors.append("LOCATION is required")
    if not (SCRAPER_DIR / "Scraper.py").exists():
        errors.append(f"Scraper.py not found in {SCRAPER_DIR}")
    if not SPINE_AUTH_TOKEN:
        errors.append("SPINE_AUTH_TOKEN is required for Brain API access")
    if errors:
        log("Validation errors: " + "; ".join(errors))
        return False
    return True


def create_batch_config():
    """Generate a batch config JSON for Scraper.py."""
    sources = [s.strip() for s in SOURCES.split(",") if s.strip()]
    config = {
        "_meta": {
            "description": f"Brain-dispatched scrape: {BUSINESS_TYPE} in {LOCATION}",
            "workflow_instance_id": WORKFLOW_INSTANCE_ID,
            "project_id": PROJECT_ID,
            "created": str(date.today()),
        },
        "sources": sources if sources else ["thomson"],
        "max_per_source": MAX_PER_SOURCE,
        "check_websites": CHECK_WEBSITES,
        "queries": [
            {"category": BUSINESS_TYPE, "location": LOCATION},
        ],
    }
    config_path = Path(tempfile.mkdtemp()) / "brain_batch_config.json"
    with open(config_path, "w") as f:
        json.dump(config, f, indent=2)
    log(f"Batch config created: {config_path}")
    return config_path


def run_scraper(config_path):
    """Run Scraper.py with the generated batch config."""
    cmd = [
        sys.executable,
        str(SCRAPER_DIR / "Scraper.py"),
        "--batch",
        str(config_path),
    ]
    log(f"Running: {' '.join(cmd)}")
    log(f"CWD: {SCRAPER_DIR}")

    result = subprocess.run(
        cmd,
        cwd=str(SCRAPER_DIR),
        capture_output=True,
        text=True,
        timeout=600,
    )

    # Log scraper output for debugging
    if result.stdout:
        for line in result.stdout.strip().split("\n"):
            log(f"[scraper] {line}")
    if result.stderr:
        for line in result.stderr.strip().split("\n"):
            log(f"[scraper:err] {line}")

    if result.returncode != 0:
        log(f"Scraper failed with code {result.returncode}")
        log(f"Stderr: {result.stderr[-2000:]}")
        return False, result.stderr

    log("Scraper completed successfully")
    return True, result.stdout


def collect_output_files():
    """Find CSV and worklist files created by this run."""
    today = str(date.today())
    output_dir = SCRAPER_DIR / "output"
    if not output_dir.exists():
        log(f"Output directory not found: {output_dir}")
        return [], []

    csv_files = sorted(output_dir.glob(f"{today}-*.csv"))
    worklist_files = sorted(output_dir.glob(f"{today}-*worklist.md"))

    # Filter to only files matching our business_type and location
    location_slug = LOCATION.lower().replace(" ", "-")
    business_slug = BUSINESS_TYPE.lower().replace(" ", "-")

    matching_csv = [f for f in csv_files if location_slug in f.name and business_slug in f.name]
    matching_worklists = [f for f in worklist_files if location_slug in f.name and business_slug in f.name]

    # If no matching files found, use today's newest files as fallback
    if not matching_csv and csv_files:
        matching_csv = [csv_files[-1]]
    if not matching_worklists and worklist_files:
        matching_worklists = [worklist_files[-1]]

    return matching_csv, matching_worklists


def extract_lead_uris(csv_files):
    """Extract spine_uri values from CSV output files."""
    uris = []
    for csv_file in csv_files:
        try:
            with open(csv_file, "r") as f:
                reader = csv_file  # We'll read manually to be safe with encoding
                content = f.read()
                for line in content.strip().split("\n")[1:]:  # Skip header
                    if '"' in line:
                        # Simple CSV parsing for the spine_uri column (last column)
                        parts = line.split(",")
                        if parts:
                            uri = parts[-1].strip().strip('"')
                            if uri.startswith("brain://"):
                                uris.append(uri)
        except Exception as e:
            log(f"Error reading CSV {csv_file}: {e}")
    return uris


def post_workflow_update(status, lead_count, output_files):
    """Post status update back to Brain for workflow tracking."""
    if not WORKFLOW_INSTANCE_ID or not SPINE_AUTH_TOKEN:
        log("Skipping Brain update (no workflow_instance_id or auth token)")
        return

    import urllib.request

    url = f"{SPINE_API_URL}/api/data?resource=workflow-instances&id={WORKFLOW_INSTANCE_ID}"
    data = json.dumps({
        "action": "update",
        "updates": {
            "step_results": json.dumps({
                "research_prospects": {
                    "status": status,
                    "lead_count": lead_count,
                    "output_files": [str(f) for f in output_files],
                }
            }),
        },
    }).encode()

    req = urllib.request.Request(
        url, data=data,
        headers={
            "Authorization": f"Bearer {SPINE_AUTH_TOKEN}",
            "Content-Type": "application/json",
        },
        method="PUT",
    )
    try:
        resp = urllib.request.urlopen(req, timeout=10)
        log(f"Workflow update posted: {resp.status}")
    except Exception as e:
        log(f"Failed to update workflow: {e}")


def main():
    log("=" * 60)
    log("Scrape Worker starting")
    log(f"  BUSINESS_TYPE: {BUSINESS_TYPE}")
    log(f"  LOCATION: {LOCATION}")
    log(f"  SOURCES: {SOURCES}")
    log(f"  MAX_PER_SOURCE: {MAX_PER_SOURCE}")
    log(f"  CHECK_WEBSITES: {CHECK_WEBSITES}")
    log(f"  WORKFLOW_INSTANCE_ID: {WORKFLOW_INSTANCE_ID}")
    log(f"  SCRAPER_DIR: {SCRAPER_DIR}")
    log("=" * 60)

    if not validate_config():
        print(json.dumps({"status": "failed", "error": "Invalid configuration"}))
        sys.exit(1)

    # Step 1: Create batch config
    config_path = create_batch_config()

    # Step 2: Run scraper
    success, output = run_scraper(config_path)
    if not success:
        post_workflow_update("failed", 0, [])
        print(json.dumps({"status": "failed", "error": output[-2000:] if output else "Unknown error"}))
        sys.exit(1)

    # Step 3: Collect output files
    csv_files, worklist_files = collect_output_files()
    all_outputs = csv_files + worklist_files

    # Step 4: Extract lead URIs
    lead_uris = extract_lead_uris(csv_files)
    lead_count = len(lead_uris)

    # Step 5: Post workflow update
    post_workflow_update("completed", lead_count, all_outputs)

    # Step 6: Return result (printed to stdout = captured by ShellExecutor)
    result = {
        "status": "completed",
        "output_files": [str(f) for f in all_outputs],
        "lead_count": lead_count,
        "workflow_instance_id": WORKFLOW_INSTANCE_ID,
        "leads_created": lead_uris,
    }
    print(json.dumps(result))
    log(f"Done. Lead count: {lead_count}")
    sys.exit(0)


if __name__ == "__main__":
    main()
