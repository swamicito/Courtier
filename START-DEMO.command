#!/bin/bash
# Double-click when you arrive — starts server + tunnel, prints URL, opens QR code.
cd "$(dirname "$0")"
echo "── Courtier demo check ──"

if ! nc -z localhost 55432 2>/dev/null; then
  echo "!! Postgres not running — open Postgres.app first, then re-run."
  read -r -p "Press enter…"; exit 1
fi
echo "✓ database"

if lsof -ti:3100 >/dev/null 2>&1; then
  echo "✓ server running"
else
  AUTH_PROVIDER=dev ALLOW_DEV_AUTH_IN_PRODUCTION=true nohup node_modules/.bin/next start -p 3100 >/tmp/next3100.log 2>&1 < /dev/null & disown
  sleep 4
  echo "✓ server started"
fi

# (re)start the pinggy tunnel — free tier expires after 60 min, so fresh is fine
pkill -f "pinggy" 2>/dev/null; sleep 1
ssh -o StrictHostKeyChecking=no -o ConnectTimeout=10 -o ServerAliveInterval=15 -p 443 -R0:localhost:3100 a.pinggy.io < /dev/null > /tmp/pinggy.log 2>&1 & disown
echo "… tunnel connecting"
for i in 1 2 3 4 5 6 7 8 9 10; do
  URL=$(cat /tmp/pinggy.log 2>/dev/null | tr -d '\033' | sed 's/\[[0-9;]*[a-zA-Z]//g' | grep -oE "https://[a-z0-9-]+\.run\.pinggy-free\.link" | head -1)
  [ -n "$URL" ] && break
  sleep 2
done

echo ""
if [ -n "$URL" ]; then
  FULL="$URL/w"
  python3 -c "
import segno
q = segno.make('$FULL', error='m')
q.save('DEMO-QR.png', scale=12, border=2, dark='#1a1a1a', light='white')
" 2>/dev/null
  echo "╔══════════════════════════════════════════════════════════╗"
  echo "║  OWNER'S PHONE: open DEMO-QR.png — they scan it          ║"
  echo "║  or type: $FULL"
  echo "║                                                          ║"
  echo "║  Sign-in beat: add /signin → Use demo identity           ║"
  echo "║  (tunnel expires 60 min after this script runs —         ║"
  echo "║   re-run this script for a fresh one)                    ║"
  echo "╚══════════════════════════════════════════════════════════╝"
  open DEMO-QR.png 2>/dev/null
else
  echo "!! tunnel failed to provision — check /tmp/pinggy.log"
  IP=$(ipconfig getifaddr en0 2>/dev/null)
  echo "   fallback, same-network only: http://$IP:3100/w"
fi
echo ""
echo "Keep the laptop awake while demoing (lid open)."
