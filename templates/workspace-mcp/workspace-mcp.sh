#!/usr/bin/env bash
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:${PATH}"
WS_PATH="${BLUEFLYIO_ROOT:-$HOME/Sites/blueflyio}"
GITLAB_TOKEN="$(op read 'op://AgentPlatform/qm2rmenpr2cztpmnx7scvt6pcq/token' --account blueflyiollc)"
export NODE_AUTH_TOKEN="$GITLAB_TOKEN"
export WORKSPACE_ROOT="$HOME/.claude/projects/$(echo "$WS_PATH" | sed 's|/|-|g')"
export MCP_TRANSPORT=stdio
exec npx -y --registry=https://gitlab.com/api/v4/projects/76273236/packages/npm/ @bluefly/agent-protocol@latest workspace-mcp
