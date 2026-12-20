#!/usr/bin/env bash
# Serverdagi zaxira nusxalarni KOMPYUTERGA tortib olish (server diski buzilsa ham ma'lumot qoladi).
# Haftada bir marta ishga tushiring (Git Bash, repo ildizida):  ./sayt-va-bot/ops/pull_backups.sh
# Nusxalarda bemor ma'lumotlari bor: papka repodan TASHQARIDA, hech qayerga yuklamang.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
key="${OKULIST_SSH_KEY:-$here/../../Okulist AI.pem}"
dest="${OKULIST_BACKUP_DIR:-$HOME/Desktop/Okulist_zaxira}"
mkdir -p "$dest"
scp -i "$key" -p "ubuntu@3.26.70.60:/opt/okulist/backups/*.db.gz" "$dest/"
ls -lt "$dest" | head -5
echo "Saqlandi: $dest"
