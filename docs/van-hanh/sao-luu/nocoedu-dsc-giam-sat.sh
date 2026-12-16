#!/usr/bin/env bash
# Canh bao neu khong co ban sao luu thanh cong trong 26 gio, hoac khoi phuc thu lan cuoi qua 9 ngay. Chay 08:00 gio VN.
set -uo pipefail
. /usr/local/lib/dsc-canh-bao.sh
DEST=/srv/backups/nocoedu-dsc
now=$(date +%s)
newest=$(ls -t "$DEST"/edu_*.tar.gz 2>/dev/null | head -1)
if [ -z "$newest" ] || [ $((now - $(stat -c %Y "$newest"))) -gt $((26*3600)) ]; then
  canh_bao tre-sao-luu "Khong co ban sao luu NocoEdu moi trong 26 gio qua (ban moi nhat: ${newest:-khong co})."
else
  canh_bao_ok tre-sao-luu "Da co ban sao luu NocoEdu moi."
fi
rt="$DEST/KHOI-PHUC-THU.txt"
if [ ! -f "$rt" ] || [ $((now - $(stat -c %Y "$rt"))) -gt $((9*86400)) ]; then
  canh_bao tre-khoi-phuc-thu "Khoi phuc thu NocoEdu khong chay trong 9 ngay qua."
else
  canh_bao_ok tre-khoi-phuc-thu "Khoi phuc thu NocoEdu da chay lai."
fi
