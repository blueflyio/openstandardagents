#!/usr/bin/env bash
set -euo pipefail
MCP_SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh disable=SC1091
source "$MCP_SCRIPT_DIR/lib.sh"
mcp_prepend_homebrew_path
NPX="$(mcp_resolve_npx)"
KB_CACHE_TOKEN="$(op read 'op://BlueflyAgents/wigy7zhacrebtn2zxegbcgpin4/password' --account "${OP_ACCOUNT}")"
exec "$NPX" -y supergateway --sse https://mcp.blueflyagents.com/mcp/sse --header "Authorization:Bearer ${KB_CACHE_TOKEN}"
