#!/usr/bin/env bash
set -euo pipefail
MCP_SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh disable=SC1091
source "$MCP_SCRIPT_DIR/lib.sh"
mcp_prepend_homebrew_path
NPX="$(mcp_resolve_npx)"
N8N_MCP_TOKEN="$(op read 'op://AgentPlatform/AgentPlatform - N8N MCP q6g3ineaarmmwsfo5p7a4kj5w4/password' --account "${OP_ACCOUNT}")"
exec "$NPX" -y supergateway --streamableHttp https://n8n.blueflyagents.com/mcp-server/http --header "authorization:Bearer ${N8N_MCP_TOKEN}"
