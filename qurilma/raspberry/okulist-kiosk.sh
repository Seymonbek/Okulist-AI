#!/usr/bin/env bash
# Chromium'ni to'liq ekran kiosk rejimida ochadi va yopilsa qayta ochadi.
# setup.sh bu faylni ~/.local/bin/okulist-kiosk.sh ga nusxalaydi va __KIOSK_URL__ ni almashtiradi.
URL="__KIOSK_URL__"
BROWSER="$(command -v chromium || command -v chromium-browser)"

# Tarmoq paydo bo'lguncha kutish (ko'pi bilan ~60 s)
for _ in $(seq 1 30); do
  curl -sf -o /dev/null --max-time 2 "$URL/api/health" && break
  sleep 2
done

while true; do
  "$BROWSER" \
    --kiosk "$URL" \
    --noerrdialogs \
    --disable-infobars \
    --no-first-run \
    --disable-session-crashed-bubble \
    --disable-features=Translate \
    --autoplay-policy=no-user-gesture-required \
    --password-store=basic \
    --check-for-update-interval=31536000
  sleep 3
done
