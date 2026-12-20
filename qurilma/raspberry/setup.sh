#!/usr/bin/env bash
# Okulist AI qurilmasini Raspberry Pi'da kiosk rejimiga o'rnatish.
#
# Talab: Raspberry Pi 4/5, Raspberry Pi OS (Bookworm yoki yangiroq, Desktop), USB kamera
# (mikrofonli bo'lsa yaxshi), monitor. Internet ulangan bo'lishi kerak.
#
# Ishlatish (Pi'ning o'zida, oddiy foydalanuvchi nomidan):
#   bash setup.sh                                  # standart manzil: Server 2
#   KIOSK_URL=https://sizning-domen.uz bash setup.sh
#
# Nima qiladi:
#   1) Chromium o'rnatilganini tekshiradi (yo'q bo'lsa o'rnatadi).
#   2) Chromium siyosati: shu manzilga kamera, mikrofon va ovozga so'rovsiz ruxsat.
#   3) Ekran o'chib qolishini o'chiradi.
#   4) Kirishda Chromium'ni to'liq ekran (kiosk) rejimida ochadigan autostart yozadi.
#      Chromium yopilsa, 3 soniyadan keyin qayta ochiladi.
set -euo pipefail

KIOSK_URL="${KIOSK_URL:-https://16-176-216-76.sslip.io}"
HERE="$(cd "$(dirname "$0")" && pwd)"
BIN_DIR="$HOME/.local/bin"
LAUNCHER="$BIN_DIR/okulist-kiosk.sh"

case "$KIOSK_URL" in
  https://*|http://localhost*|http://127.0.0.1*) ;;
  *) echo "Xato: kamera va mikrofon faqat HTTPS (yoki localhost) da ishlaydi: $KIOSK_URL" >&2; exit 1 ;;
esac

echo "==> Chromium"
if ! command -v chromium >/dev/null 2>&1 && ! command -v chromium-browser >/dev/null 2>&1; then
  sudo apt-get update
  sudo apt-get install -y chromium || sudo apt-get install -y chromium-browser
fi

echo "==> Chromium siyosati (kamera/mikrofon ruxsati): $KIOSK_URL"
ORIGIN="$(printf '%s' "$KIOSK_URL" | sed -E 's#^(https?://[^/]+).*#\1#')"
POLICY_JSON="$(sed "s#__ORIGIN__#$ORIGIN#g" "$HERE/chromium-policy.json")"
for dir in /etc/chromium/policies/managed /etc/chromium-browser/policies/managed; do
  sudo mkdir -p "$dir"
  printf '%s\n' "$POLICY_JSON" | sudo tee "$dir/okulist-kiosk.json" >/dev/null
done

echo "==> Ekran o'chishini o'chirish"
if command -v raspi-config >/dev/null 2>&1; then
  sudo raspi-config nonint do_blanking 1 || true   # 1 = ekran o'chmaydi
fi

echo "==> Ishga tushiruvchi skript: $LAUNCHER"
mkdir -p "$BIN_DIR"
sed "s#__KIOSK_URL__#$KIOSK_URL#g" "$HERE/okulist-kiosk.sh" > "$LAUNCHER"
chmod +x "$LAUNCHER"

echo "==> Autostart (Wayland/labwc va X11/LXDE)"
mkdir -p "$HOME/.config/labwc" "$HOME/.config/lxsession/LXDE-pi"
for f in "$HOME/.config/labwc/autostart" "$HOME/.config/lxsession/LXDE-pi/autostart"; do
  touch "$f"
  grep -q "okulist-kiosk.sh" "$f" || echo "$LAUNCHER &" >> "$f"
done

echo
echo "Tayyor. Pi'ni qayta yoqing: sudo reboot"
echo "Keyin qurilmada logotipni 5 soniya bosib turing -> PIN -> qurilma ID/kalit va ekran kalibrlashi (px/mm)."
