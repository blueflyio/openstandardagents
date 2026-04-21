#!/usr/bin/env bash
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:${PATH}"
ROOT="${BLUEFLYIO_ROOT:-$HOME/Sites/blueflyio}"
export AGENTBLU_API_URL=https://agentblu.ai
export AGENTBLU_API_KEY="$(op read 'op://AgentPlatform/wqqlaroupmiiu5pu75rhq3stda/password' --account blueflyiollc)"
exec node "$ROOT/worktrees/agentblue.ai/agentblu-tools-mcp.mjs"
