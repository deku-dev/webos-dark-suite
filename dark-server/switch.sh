#!/bin/sh
# Run manually over SSH, outside init.d, when no USB media is playing.
set -eu
cd /var/lib/webosbrew/dark-server-1.5.1
case "${1:-}" in rust|node) ;; *) echo "Usage: $0 rust|node"; exit 2;; esac
pidfile=/tmp/darkplayer-server.pid
pid=$(cat "$pidfile")
case "$pid" in ''|*[!0-9]*) exit 1;; esac
[ "$pid" -gt 1 ]
if [ "$(readlink /proc/$pid/exe)" != "$PWD/dark-server" ]; then
    test "$(tr '\000' ' ' < /proc/$pid/cmdline)" = "/usr/bin/node /var/lib/webosbrew/darkplayer-server.js "
fi
awk '$2 ~ /:49C8$/ && $4=="01" {exit 1}' /proc/net/tcp || { echo "USB stream active"; exit 1; }
test -x ../init.d/30-darkplayer-server
test -f ../darkplayer-server.js
test -x dark-server
if [ "$1" = node ]; then touch use-node; else rm -f use-node; fi
kill "$pid"
sleep 1
if kill -0 "$pid" 2>/dev/null; then exit 1; fi
../init.d/30-darkplayer-server
sleep 2
readlink "/proc/$(cat "$pidfile")/exe"
curl -fsS --max-time 4 http://127.0.0.1:18888/api/health
curl -fsS --max-time 5 http://127.0.0.1:8888/r/status
grep 'SSAP Pointer WebSocket READY!' /tmp/darkplayer-server.log
