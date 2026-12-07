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
exec setpriv --reuid=node --regid=node --init-groups --no-new-privs "$@"
