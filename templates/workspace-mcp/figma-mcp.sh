#!/usr/bin/env bash
set -euo pipefail
MCP_SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh disable=SC1091
source "$MCP_SCRIPT_DIR/lib.sh"
mcp_prepend_homebrew_path
NPX="$(mcp_resolve_npx)"
FIGMA_ACCESS_TOKEN="$(op read 'op://AgentPlatform/2f24unbxnx2std3hcjonkg5g3a/password' --account "${OP_ACCOUNT}")"
exec "$NPX" -y supergateway --sse https://mcp.figma.com/mcp --header "X-Figma-Token:${FIGMA_ACCESS_TOKEN}"
