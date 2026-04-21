#!/usr/bin/env bash
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:${PATH}"
exec node "${HOME}/.mcp/wikis-mcp-server/index.js"
