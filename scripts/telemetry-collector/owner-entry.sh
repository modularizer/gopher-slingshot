#!/bin/sh
# Make a one-time tmpfs copy inside the collector, then drop privileges.
set -eu
umask 077
private=/run/collector-secret/owner.pem
cp -- /run/secrets/gopher-collector.pem "$private"
chown node:node /run/collector-secret "$private"
chmod 0700 /run/collector-secret
chmod 0600 "$private"
export COLLECTOR_PRIVATE_KEY_FILE="$private"
if [ -f /run/secrets/gopher-enrollment ]; then
  enrollment=/run/collector-secret/enrollment
  cp -- /run/secrets/gopher-enrollment "$enrollment"
  chown node:node "$enrollment"
  chmod 0600 "$enrollment"
  export COLLECTOR_ENROLLMENT_FILE="$enrollment"
fi
exec setpriv --reuid=node --regid=node --init-groups --no-new-privs "$@"
