#!/bin/sh
# Makes the data directory writable for the app, then runs it without root.
#
# Started as root (the default): owns DATA_DIR by PUID:PGID (default 1000:1000,
# the image's "node" user) so a host folder mounted at /data works, then drops
# to that user. Started as another user (compose `user:`): only checks that
# DATA_DIR is writable and explains what to do if it is not.
set -eu

DATA_DIR=${DATA_DIR:-/data}
PUID=${PUID:-1000}
PGID=${PGID:-1000}

not_writable() {
  echo "Error: $DATA_DIR is not writable by user $1." >&2
  echo "Make the mounted folder writable for that user, e.g. 'sudo chown -R $1 <host folder>' on the host," >&2
  echo "or set PUID/PGID to a user and group that can write it (for a network share: the share's owner)." >&2
  exit 1
}

if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR"
  # Fix only what is owned by someone else, so restarts stay fast. Some mounts
  # (NFS with root squashing, SMB/CIFS) do not allow changing owners: then go on
  # and rely on the folder's permissions.
  if find "$DATA_DIR" \( ! -user "$PUID" -o ! -group "$PGID" \) -print -quit | grep -q .; then
    echo "Setting the owner of $DATA_DIR to $PUID:$PGID"
    if ! chown -R "$PUID:$PGID" "$DATA_DIR" 2>/dev/null; then
      echo "Warning: cannot change owners in $DATA_DIR (network share?); using its current permissions." >&2
    fi
  fi
  setpriv --reuid="$PUID" --regid="$PGID" --clear-groups -- test -w "$DATA_DIR" || not_writable "$PUID:$PGID"
  exec setpriv --reuid="$PUID" --regid="$PGID" --clear-groups -- "$@"
fi

# Started with compose `user:`: removing it lets the container fix ownership itself.
[ -w "$DATA_DIR" ] || not_writable "$(id -u):$(id -g)"
exec "$@"
