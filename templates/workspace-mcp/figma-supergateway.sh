#!/usr/bin/env bash
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:${PATH}"
FIGMA_ACCESS_TOKEN="$(op read 'op://AgentPlatform/2f24unbxnx2std3hcjonkg5g3a/password' --account blueflyiollc)"
export FIGMA_ACCESS_TOKEN
exec npx -y supergateway --sse https://mcp.figma.com/mcp --header "X-Figma-Token:${FIGMA_ACCESS_TOKEN}"
