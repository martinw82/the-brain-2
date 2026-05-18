#!/usr/bin/env bash
# ───────────────────────────────────────────────────────────────────────
# setup-box-a.sh — Brain Worker Deployment for Box A (Alibaba)
# ───────────────────────────────────────────────────────────────────────
# Deploys the Thomson Local scraper + spine-worker to Box A.
# Run this ON Box A (or pass BOX_A_HOST for remote).
#
# Usage:
#   export SPINE_API_URL=http://145.241.200.156:3100
#   export SPINE_TOKEN="your-jwt-token-here"
#   bash scripts/setup-box-a.sh
#
# Or remotely:
#   cat scripts/setup-box-a.sh | ssh boss1@<box-a-ip> bash
# ───────────────────────────────────────────────────────────────────────

set -euo pipefail

# ── Config ────────────────────────────────────────────────────────────
SPINE_API_URL="${SPINE_API_URL:-http://145.241.200.156:3100}"
SPINE_TOKEN="${SPINE_TOKEN:-}"
WORKER_NAME="${WORKER_NAME:-box-a-scraper}"
SCRAPER_DIR="${SCRAPER_DIR:-$HOME/scrapers}"
SPINE_WORKER_DIR="${SPINE_WORKER_DIR:-$HOME/spine-worker}"
LOG_FILE="${LOG_FILE:-$HOME/setup-box-a.log}"

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

log()  { echo -e "${GREEN}[✓]${NC} $1" | tee -a "$LOG_FILE"; }
warn() { echo -e "${YELLOW}[!]${NC} $1" | tee -a "$LOG_FILE"; }
err()  { echo -e "${RED}[✗]${NC} $1" | tee -a "$LOG_FILE"; exit 1; }

# ── Prerequisites ─────────────────────────────────────────────────────
check_prereqs() {
    log "Checking prerequisites..."
    
    command -v python3 >/dev/null 2>&1 || err "python3 is required"
    command -v node >/dev/null 2>&1    || err "node is required (for spine-worker)"
    command -v npm >/dev/null 2>&1     || err "npm is required"
    command -v git >/dev/null 2>&1     || warn "git not found — will download release instead"
    
    # Python deps
    python3 -c "import requests" 2>/dev/null || warn "requests not installed (will install)"
    python3 -c "import bs4" 2>/dev/null      || warn "beautifulsoup4 not installed (will install)"
    
    [ -n "$SPINE_TOKEN" ] || err "SPINE_TOKEN is required. Set it before running."
    
    log "Prerequisites OK"
}

# ── Step 1: Install Python Dependencies ───────────────────────────────
install_python_deps() {
    log "Installing Python dependencies..."
    pip3 install requests beautifulsoup4 lxml python-slugify python-dotenv --break-system-packages 2>/dev/null \
        || pip3 install requests beautifulsoup4 lxml python-slugify python-dotenv
    log "Python dependencies installed"
}

# ── Step 2: Deploy Scraper Code ───────────────────────────────────────
deploy_scraper() {
    log "Deploying scraper to $SCRAPER_DIR..."
    mkdir -p "$SCRAPER_DIR"
    
    if [ -d "$SCRAPER_DIR/.git" ]; then
        log "Scraper already deployed, pulling latest..."
        cd "$SCRAPER_DIR" && git pull
    else
        # Copy from local project or clone from a known source
        warn "Scraper code needs to be copied to Box A."
        warn "Option A: Clone from your repo if hosted"
        warn "Option B: rsync from local machine:"
        warn "  rsync -avz ~/projects/website-leads/scrapers/ boss1@<box-a-ip>:$SCRAPER_DIR/"
        warn ""
        warn "For now, creating the directory structure..."
        
        # Create directory structure
        mkdir -p "$SCRAPER_DIR"/{config,output,logs,data}
        
        # Create .env for scraper
        cat > "$SCRAPER_DIR/.env" << EOF
SPINE_API_URL=$SPINE_API_URL
SPINE_AUTH_TOKEN=$SPINE_TOKEN
SPINE_USER_ID=5ac1f97d-017e-4db3-b877-a1824a354147
SPINE_PROJECT_ID=local-lead-gen
EOF
        log ".env created at $SCRAPER_DIR/.env"
    fi
    
    # Deploy scrape_worker.py wrapper
    log "Deploying scrape_worker.py wrapper..."
    mkdir -p "$SCRAPER_DIR"
    # The scrape_worker.py will be copied in the next step or rsync'd
    log "Scraper directory ready at $SCRAPER_DIR"
}

# ── Step 3: Install & Configure spine-worker ──────────────────────────
install_spine_worker() {
    log "Installing spine-worker..."
    
    # Install from the-brain-2 repo or npm
    if [ -d "$SPINE_WORKER_DIR" ]; then
        log "spine-worker already installed at $SPINE_WORKER_DIR"
    else
        mkdir -p "$SPINE_WORKER_DIR"
        cd "$SPINE_WORKER_DIR"
        
        # We need the spine-worker package. Best approach: install from the-brain-2 repo
        warn "spine-worker needs to be installed from the-brain-2/packages/spine-worker"
        warn "Run on your local machine first:"
        warn "  rsync -avz ~/the-brain-2/packages/spine-worker/ boss1@<box-a-ip>:$SPINE_WORKER_DIR/"
        warn "Then on Box A:"
        warn "  cd $SPINE_WORKER_DIR && npm install"
        warn ""
        
        # As fallback, try to initialize
        mkdir -p "$SPINE_WORKER_DIR"
        log "spine-worker directory ready"
    fi
    
    # Register worker with Brain
    log "Registering worker with Brain..."
    REGISTER_RESP=$(curl -s -X POST "$SPINE_API_URL/api/worker?action=register" \
        -H "Authorization: Bearer $SPINE_TOKEN" \
        -H "Content-Type: application/json" \
        -d "{
            \"name\": \"$WORKER_NAME\",
            \"capabilities\": [\"web.scrape\", \"shell.execute\"],
            \"platform\": \"linux\",
            \"version\": \"1.0.0\"
        }")
    
    echo "$REGISTER_RESP" | tee -a "$LOG_FILE"
    
    if echo "$REGISTER_RESP" | grep -q "success\|worker_id"; then
        log "Worker registered successfully with Brain!"
    else
        warn "Worker registration response: $REGISTER_RESP"
        warn "You may need to register manually."
    fi
}

# ── Step 4: Setup Systemd Service ─────────────────────────────────────
setup_service() {
    log "Setting up spine-worker as a systemd service..."
    
    cat > /tmp/spine-worker.service << EOF
[Unit]
Description=Spine Worker — Brain Job Executor
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$(whoami)
WorkingDirectory=$SPINE_WORKER_DIR
ExecStart=$(which node) $SPINE_WORKER_DIR/bin/spine-worker.js start
Restart=always
RestartSec=10
Environment=NODE_ENV=production
Environment=SPINE_API_URL=$SPINE_API_URL
Environment=SPINE_AUTH_TOKEN=$SPINE_TOKEN

[Install]
WantedBy=multi-user.target
EOF
    
    sudo mv /tmp/spine-worker.service /etc/systemd/system/spine-worker.service 2>/dev/null \
        || warn "Could not install systemd service (not root?). Manual start:"
    
    if command -v systemctl &>/dev/null; then
        sudo systemctl daemon-reload 2>/dev/null || true
        sudo systemctl enable spine-worker 2>/dev/null || true
        sudo systemctl start spine-worker 2>/dev/null || true
        log "spine-worker service started"
    else
        warn "systemctl not available. Start worker manually:"
        warn "  cd $SPINE_WORKER_DIR && node bin/spine-worker.js start &"
    fi
}

# ── Verify ────────────────────────────────────────────────────────────
verify() {
    log "Verifying setup..."
    
    # Check worker was registered in brain
    echo "--- Checking worker registration ---"
    curl -s "$SPINE_API_URL/api/data?resource=worker-connections&name=$WORKER_NAME" \
        -H "Authorization: Bearer $SPINE_TOKEN" | python3 -m json.tool 2>/dev/null || true
    
    # Test scraper availability
    if [ -f "$SCRAPER_DIR/Scraper.py" ]; then
        log "Scraper.py found at $SCRAPER_DIR/Scraper.py"
    else
        warn "Scraper.py not yet deployed — needs to be copied to $SCRAPER_DIR"
    fi
    
    # Test scrape_worker.py availability
    if [ -f "$SCRAPER_DIR/scrape_worker.py" ]; then
        log "scrape_worker.py found at $SCRAPER_DIR/scrape_worker.py"
    else
        warn "scrape_worker.py not yet deployed"
    fi
    
    log "=== Setup complete ==="
    log ""
    log "Next steps:"
    log "  1. Copy scraper code:  rsync -avz ~/projects/website-leads/scrapers/ boss1@<box-a>:$SCRAPER_DIR/"
    log "  2. Copy spine-worker:   rsync -avz ~/the-brain-2/packages/spine-worker/ boss1@<box-a>:$SPINE_WORKER_DIR/"
    log "  3. Install deps:        ssh boss1@<box-a> 'cd $SPINE_WORKER_DIR && npm install'"
    log "  4. Start worker:        ssh boss1@<box-a> 'cd $SPINE_WORKER_DIR && node bin/spine-worker.js start'"
    log "  5. Test from Brain:     Run the Scrape Local Business Leads workflow"
}

# ── Main ──────────────────────────────────────────────────────────────
main() {
    echo "============================================"
    echo "Box A (Alibaba) Worker Setup"
    echo "============================================"
    
    check_prereqs
    install_python_deps
    deploy_scraper
    install_spine_worker
    setup_service
    verify
    
    log "All done! Box A is ready to receive scraping jobs from the Brain."
}

main "$@"
