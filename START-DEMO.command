#!/bin/bash
# Double-click when you arrive — verifies server + tunnel, prints the demo URL.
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

# tunnel runs as a launchd service — reload it if it died
if ! launchctl list 2>/dev/null | grep -q courtier.demotunnel; then
  launchctl load ~/Library/LaunchAgents/com.courtier.demotunnel.plist 2>/dev/null
  sleep 8
fi
if curl -s --max-time 8 -o /dev/null "https://courtier-westfield-demo.loca.lt/signin"; then
  echo "✓ tunnel live"
else
  echo "… tunnel restarting, give it 10 seconds and check the URL below"
  launchctl unload ~/Library/LaunchAgents/com.courtier.demotunnel.plist 2>/dev/null
  launchctl load ~/Library/LaunchAgents/com.courtier.demotunnel.plist 2>/dev/null
fi

echo ""
IP=$(ipconfig getifaddr en0 2>/dev/null); [ -z "$IP" ] && IP=$(ipconfig getifaddr en1 2>/dev/null)
echo "╔══════════════════════════════════════════════════════════╗"
echo "║  RELIABLE — phone + laptop on same network:              ║"
echo "║  http://$IP:3100/clubs/westfield-indoor-tennis-club"
echo "║                                                          ║"
echo "║  INTERNET URL (flaky free tier, use as backup):          ║"
echo "║  https://courtier-westfield-demo.loca.lt                 ║"
echo "║  Sign in: add /signin → Use demo identity → Westfield    ║"
echo "╚══════════════════════════════════════════════════════════╝"
echo ""
echo "Keep the laptop awake while demoing (lid open)."
