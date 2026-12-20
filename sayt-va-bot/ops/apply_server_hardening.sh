#!/usr/bin/env bash
# Server 1 ni mustahkamlash: har kecha zaxira, xavfsizlik sarlavhalari, firewall.
# Takror ishga tushirsa bo'ladi (idempotent). Nginx xato bersa — avvalgi sozlama tiklanadi.
# Ishga tushirish (kompyuterdan, repo ildizida):
#   ssh -i "Okulist AI.pem" ubuntu@3.26.70.60 'sudo bash -s' < sayt-va-bot/ops/apply_server_hardening.sh
# (ops/ fayllari oldin /opt/okulist/ops ga deploy.sh orqali ko'chirilgan bo'lishi kerak)
set -euo pipefail
ops=/opt/okulist/ops
stamp=$(date +%Y%m%d-%H%M%S)

echo "== 1/3 Har kecha zaxira (systemd timer)"
install -m 0644 "$ops/okulist-backup.service" /etc/systemd/system/okulist-backup.service
install -m 0644 "$ops/okulist-backup.timer" /etc/systemd/system/okulist-backup.timer
install -d -o ubuntu -g ubuntu -m 0750 /opt/okulist/backups
systemctl daemon-reload
systemctl enable --now okulist-backup.timer
systemctl start okulist-backup.service          # birinchi nusxa hozir
ls -la /opt/okulist/backups | tail -2

echo "== 2/3 Xavfsizlik sarlavhalari (nginx)"
site=/etc/nginx/sites-available/okulist
cp -a "$site" "/etc/nginx/backup-okulist-$stamp"
install -m 0644 "$ops/nginx-security.conf" /etc/nginx/snippets/okulist-security.conf
python3 - "$site" <<'PY'
import re, sys
p = sys.argv[1]; s = open(p).read()
inc = "include /etc/nginx/snippets/okulist-security.conf;"
if inc not in s:
    # server darajasida (HTTPS blokda) — add_header'siz location'lar meros oladi
    s = s.replace("    client_max_body_size 2M;", "    client_max_body_size 2M;\n    " + inc, 1)
    # o'z add_header'i bor location'lar merosni yo'qotadi — ularga ham qo'shamiz
    s = s.replace('        add_header Cache-Control "public, immutable";', '        add_header Cache-Control "public, immutable";\n        ' + inc, 1)
    s = s.replace('        add_header Cache-Control "no-cache";', '        add_header Cache-Control "no-cache";\n        ' + inc, 1)
open(p, "w").write(s)
PY
if nginx -t 2>/dev/null; then
    systemctl reload nginx
else
    echo "nginx sozlamasi xato — tiklanmoqda" >&2
    cp -a "/etc/nginx/backup-okulist-$stamp" "$site"
    nginx -t && systemctl reload nginx
    exit 1
fi

echo "== 3/3 Firewall (faqat 22, 80, 443)"
ufw allow 22/tcp >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
ufw --force enable >/dev/null
ufw status | head -8
echo "Tayyor."
