#!/usr/bin/env bash
# Install the verified, version-pinned native test driver on an ephemeral runner.
set -euo pipefail
maestro_root="${RUNNER_TEMP:?}/gopher-maestro"
mkdir -p "$maestro_root"
curl --fail --show-error --silent --location --retry 2 \
  https://github.com/mobile-dev-inc/Maestro/releases/download/cli-2.13.0/maestro.zip \
  -o "$maestro_root/maestro.zip"
(
  cd "$maestro_root"
  echo 'ccc536679ed35e3a84b7e9e5c364f2371204c291fb331fec8c00e3e496dda5ff  maestro.zip' | shasum -a 256 -c -
  unzip -oq maestro.zip
)
printf '%s\n' "$maestro_root/maestro/bin" >> "${GITHUB_PATH:?}"
