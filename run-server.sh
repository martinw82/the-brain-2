#!/bin/bash
# Debug marker 1
echo "RUN-SERVER STARTED" > /tmp/run-server-mark.txt

cd /root/.openclaw/brain-local

echo "AFTER CD" >> /tmp/run-server-mark.txt

# Auto-export all variables from .env files
set -a
[ -f .env ] && source .env
[ -f .env.keys ] && source .env.keys
set +a

echo "AFTER SOURCE" >> /tmp/run-server-mark.txt

# Debug: dump environment to file
{
  echo "=== ENV DEBUG ==="
  env | grep -E "DB_|JWT" || true
  echo "DB_PASSWORD=${DB_PASSWORD:-<not set>}"
  echo "================="
} > /tmp/run-server-env.txt 2>&1

echo "AFTER DEBUG DUMP" >> /tmp/run-server-mark.txt

# Set required vars
export LOCAL_MODE=true

echo "BEFORE EXEC" >> /tmp/run-server-mark.txt

exec node scripts/local-server.js