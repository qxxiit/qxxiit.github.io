#!/bin/zsh
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node server.mjs & server=$!
trap 'kill "$server" 2>/dev/null' EXIT
for attempt in {1..30}; do
 sleep 0.2
 if ! kill -0 "$server" 2>/dev/null; then exit 1; fi
 if curl -fsS -o /dev/null http://127.0.0.1:4271/ 2>/dev/null; then
 open http://127.0.0.1:4271/
 break
 fi
done
wait "$server"
