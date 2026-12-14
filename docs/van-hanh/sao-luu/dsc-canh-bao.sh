#!/usr/bin/env bash
# Gui canh bao Lark qua webhook bot tuy chinh. URL nam o /etc/dsc-sao-luu/lark-webhook (chmod 600), khong dua vao script.
# Dung: canh_bao <khoa-loi> "<noi dung>" | canh_bao_ok <khoa-loi> "<noi dung>"
CB_DIR=/var/lib/dsc-canh-bao
CB_URL_FILE=/etc/dsc-sao-luu/lark-webhook
CB_GIAN_CACH=${CB_GIAN_CACH:-43200}   # 12 gio giua hai tin cung loai loi
mkdir -p "$CB_DIR"; chmod 700 "$CB_DIR"
_cb_gui() {
  [ -s "$CB_URL_FILE" ] || { echo "$(date -Is) canh bao KHONG gui (chua co $CB_URL_FILE): $1"; return 1; }
  python3 - "$1" "$(cat "$CB_URL_FILE")" <<'PY' || echo "$(date -Is) gui Lark that bai"
import json, sys, urllib.request
req = urllib.request.Request(sys.argv[2], data=json.dumps({"msg_type":"text","content":{"text":sys.argv[1]}}).encode(),
                             headers={"Content-Type":"application/json"})
r = json.load(urllib.request.urlopen(req, timeout=20))
sys.exit(0 if r.get("code", 0) == 0 else 1)
PY
}
canh_bao() {
  local f="$CB_DIR/$1" now; now=$(date +%s)
  if [ -f "$f" ] && [ $((now - $(cat "$f"))) -lt "$CB_GIAN_CACH" ]; then return 0; fi
  _cb_gui "[NocoEdu - CANH BAO] $2 ($(hostname), $(date '+%d/%m/%Y %H:%M'))" && echo "$now" > "$f"
}
canh_bao_ok() {
  local f="$CB_DIR/$1"
  [ -f "$f" ] || return 0
  _cb_gui "[NocoEdu - DA HOI PHUC] $2 ($(date '+%d/%m/%Y %H:%M'))" && rm -f "$f"
}
