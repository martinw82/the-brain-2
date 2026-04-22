#!/bin/bash
cd /root/.openclaw/brain-local

# Load .env files
[ -f .env ] && source .env
[ -f .env.keys ] && source .env.keys

# Set required vars
export LOCAL_MODE=true
export JWT_SECRET='!wI_2TOr$<(hwu+G'
export DB_HOST='gateway01.eu-central-1.prod.aws.tidbcloud.com'
export DB_PORT='4000'
export DB_USER='YbciHGZkHDgJ1BF.root'
export DB_PASSWORD='zCrxX3Bx02nDaY1S'
export DB_NAME='the_brain'
export DB_SSL='true'

exec node scripts/local-server.js