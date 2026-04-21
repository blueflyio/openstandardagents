#!/usr/bin/env bash
# Shared helpers for workspace/mcp launchers (agent-buildkit).
# BLUEFLYIO_ROOT defaults to ~/Sites/blueflyio; override for non-standard layouts.
export OP_ACCOUNT="${OP_ACCOUNT:-blueflyiollc}"

mcp_prepend_homebrew_path() {
  export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:${PATH}"
}

mcp_resolve_npx() {
  command -v npx
}

mcp_repo_root() {
  printf '%s' "${BLUEFLYIO_ROOT:-$HOME/Sites/blueflyio}"
}
