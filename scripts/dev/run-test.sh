#!/bin/bash
# Start server in background
nohup node scripts/local-server.js > /tmp/brain-server.log 2>&1 &
SERVER_PID=$!
echo "Server PID: $SERVER_PID"

# Wait for server to be ready
for i in $(seq 1 20); do
  if curl -s http://localhost:3100/api/health > /dev/null; then
    echo "Server is up"
    break
  fi
  sleep 1
done

# Run test
node test-save.js

# Stop server
kill $SERVER_PID
echo "Server stopped"
