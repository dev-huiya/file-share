#!/bin/sh
set -e
# root로 시작했으면 /data 권한을 맞춘 뒤 일반 사용자로 내려간다.
if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR"
  if [ "$(stat -c %u:%g "$DATA_DIR")" != "$PUID:$PGID" ]; then
    # NAS처럼 소유자를 못 바꾸는 마운트도 있으므로 실패해도 계속한다
    chown -R "$PUID:$PGID" "$DATA_DIR" || echo "warning: could not change the owner of $DATA_DIR"
  fi
  exec su-exec "$PUID:$PGID" "$@"
fi
exec "$@"
