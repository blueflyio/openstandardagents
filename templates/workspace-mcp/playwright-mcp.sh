#!/usr/bin/env bash
set -euo pipefail
MCP_SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib.sh disable=SC1091
source "$MCP_SCRIPT_DIR/lib.sh"
mcp_prepend_homebrew_path
NPX="$(mcp_resolve_npx)"
exec "$NPX" -y @playwright/mcp@latest
