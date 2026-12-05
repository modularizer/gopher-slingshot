#!/usr/bin/env bash
# Bootstrap and verify the development workspace in one command.
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
corepack enable
if [[ -f pnpm-lock.yaml ]]; then
  pnpm install --frozen-lockfile
else
  pnpm install --no-frozen-lockfile
fi
pnpm format
pnpm check
