#!/usr/bin/env bash
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:${PATH}"
N8N_MCP_TOKEN="$(op read 'op://AgentPlatform/AgentPlatform - N8N MCP q6g3ineaarmmwsfo5p7a4kj5w4/password' --account blueflyiollc)"
exec npx -y supergateway --streamableHttp https://n8n.blueflyagents.com/mcp-server/http --header "authorization:Bearer ${N8N_MCP_TOKEN}"
