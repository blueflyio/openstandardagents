#!/usr/bin/env bash
set -euo pipefail
MCP_SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh disable=SC1091
source "$MCP_SCRIPT_DIR/lib.sh"
mcp_prepend_homebrew_path
NPX="$(mcp_resolve_npx)"
REPO_ROOT="$(mcp_repo_root)"
exec "$NPX" -y @modelcontextprotocol/server-filesystem@latest "${REPO_ROOT}" "${AGENT_PLATFORM_VOLUME:-/Volumes/AgentPlatform}"
