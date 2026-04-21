#!/usr/bin/env bash
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:${PATH}"
KB_CACHE_TOKEN="$(op read 'op://BlueflyAgents/wigy7zhacrebtn2zxegbcgpin4/password' --account blueflyiollc)"
exec npx -y supergateway --sse https://mcp.blueflyagents.com/mcp/sse --header "Authorization:Bearer ${KB_CACHE_TOKEN}"
