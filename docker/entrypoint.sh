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

if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR"
  # Fix only what is owned by someone else, so restarts stay fast.
  if find "$DATA_DIR" \( ! -user "$PUID" -o ! -group "$PGID" \) -print -quit | grep -q .; then
    echo "Setting the owner of $DATA_DIR to $PUID:$PGID"
    chown -R "$PUID:$PGID" "$DATA_DIR"
  fi
  exec setpriv --reuid="$PUID" --regid="$PGID" --clear-groups -- "$@"
fi

if [ ! -w "$DATA_DIR" ]; then
  echo "Error: $DATA_DIR is not writable by user $(id -u):$(id -g)." >&2
  echo "Make the mounted folder writable for that user, e.g. 'sudo chown -R $(id -u):$(id -g) <host folder>'," >&2
  echo "or remove 'user:' from the compose file so the container can fix the ownership itself." >&2
  exit 1
fi
exec "$@"
