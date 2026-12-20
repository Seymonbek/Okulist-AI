#!/usr/bin/env bash
# Server 1 (t3.micro, 1 GB RAM) uchun xotira sozlamasi — instance turini o'zgartirmasdan.
#
#  - zram: RAM'ning yarmi hajmida siqilgan swap (zstd, odatda 2.5–3x siqiladi).
#    Diskdagi /swapfile (EBS) dan o'nlab marta tez; /swapfile zaxira sifatida qoladi (past prioritet).
#  - vm.swappiness=150, vm.page-cluster=0 — zram uchun tavsiya etilgan qiymatlar (kernel >= 5.8).
#
# Ishga tushirish:  ssh ... 'sudo bash -s' < ops/apply_memory_tuning.sh
# Bekor qilish:     sudo systemctl disable --now okulist-zram; sudo rm /etc/sysctl.d/90-okulist-zram.conf; sudo sysctl --system
set -euo pipefail

[[ $EUID -eq 0 ]] || { echo "root sifatida ishga tushiring (sudo)" >&2; exit 1; }
modinfo zram >/dev/null

cat > /usr/local/sbin/okulist-zram <<'EOF'
#!/usr/bin/env bash
set -euo pipefail
case "${1:-start}" in
  start)
    modprobe zram num_devices=1
    if swapon --show=NAME --noheadings | grep -q '^/dev/zram0$'; then exit 0; fi
    # Ba'zi yadrolarda modul 0 qurilma bilan yuklanadi — qurilmani o'zimiz qo'shamiz
    [[ -e /dev/zram0 ]] || cat /sys/class/zram-control/hot_add >/dev/null
    udevadm settle 2>/dev/null || true
    mem_kb=$(awk '/MemTotal/ {print $2}' /proc/meminfo)
    zramctl /dev/zram0 --algorithm zstd --size "$((mem_kb / 2))K"
    mkswap -q /dev/zram0
    swapon --priority 100 /dev/zram0
    ;;
  stop)
    swapoff /dev/zram0 2>/dev/null || true
    # yangi util-linux'da --reset qurilmani o'chirib ham yuboradi — to'xtatishda aynan shu kerak
    zramctl --reset /dev/zram0 2>/dev/null || true
    ;;
esac
EOF
chmod 755 /usr/local/sbin/okulist-zram

cat > /etc/systemd/system/okulist-zram.service <<'EOF'
[Unit]
Description=Okulist: zram siqilgan swap
DefaultDependencies=no
Before=swap.target okulist-api.service okulist-bot.service
After=local-fs.target

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/usr/local/sbin/okulist-zram start
ExecStop=/usr/local/sbin/okulist-zram stop

[Install]
WantedBy=multi-user.target
EOF

cat > /etc/sysctl.d/90-okulist-zram.conf <<'EOF'
vm.swappiness = 150
vm.page-cluster = 0
EOF

systemctl daemon-reload
systemctl enable --now okulist-zram.service
sysctl -q --system

echo "== Natija"
swapon --show
zramctl
free -m
