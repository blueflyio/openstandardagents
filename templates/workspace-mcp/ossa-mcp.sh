#!/usr/bin/env bash
set -euo pipefail
if [[ -z "${ORACLE_TAILSCALE_HOST:-}" ]]; then
  echo "mcp(ossa): set ORACLE_TAILSCALE_HOST to your Oracle host Tailscale DNS name (example: oracle-host.tailnet-name.ts.net)." >&2
  exit 1
fi
export OSSA_VERSION=0.5.1
export OSSA_DEPLOY_URL="http://${ORACLE_TAILSCALE_HOST}:3025"
export BUILDER_URL=https://studio.blueflyagents.com
exec ossa mcp serve
