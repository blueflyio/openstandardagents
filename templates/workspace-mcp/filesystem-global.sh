#!/usr/bin/env bash
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:${PATH}"
ROOT="${BLUEFLYIO_ROOT:-$HOME/Sites/blueflyio}"
VOL="${AGENT_PLATFORM_VOLUME:-/Volumes/AgentPlatform}"
exec npx -y @modelcontextprotocol/server-filesystem@2025.11.25 "$ROOT" "$VOL"
