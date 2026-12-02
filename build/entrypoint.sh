#!/bin/sh
set -eu

config=$(jq -cen --arg url "${SIGNER_API_URL:-}" '
  $url | gsub("^\\s+|\\s+$"; "") |
  if length == 0 then {}
  else {signerAPIURL: .} end
')
printf 'window.__VKS_SIGNER_CONFIG__ = %s;\n' "$config" > /tmp/runtime-config.js
exec "$@"
