#!/usr/bin/env bash
# Signs this machine in to Tabi and saves an API key for your coding agent.
# It opens a page in your browser. Approve there and the key is saved to
# ~/.tabi/key. The key is never printed, so it stays out of the agent's chat.
#
# Usage: bash login.sh          a test key (every free step)
#        bash login.sh --live   a live key (renders and graphics, spends credits)
set -euo pipefail

BASE="${TABI_URL:-https://www.tabi.sh}"
DIR="${TABI_HOME:-$HOME/.tabi}"
WAIT="${TABI_WAIT:-100}"
MODE=test
[ "${1:-}" = "--live" ] && MODE=live

umask 077
mkdir -p "$DIR"
KEY="$DIR/key"
PENDING="$DIR/pending-$MODE"

hash() {
  if command -v shasum >/dev/null 2>&1; then shasum -a 256; else sha256sum; fi | cut -d' ' -f1
}

# A saved key that still works means there is nothing to do.
if [ -s "$KEY" ]; then
  saved="$(cat "$KEY")"
  if [ "$MODE" = test ] || [ "${saved#tabi_live_}" != "$saved" ]; then
    status="$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $saved" "$BASE/api/v1/garments" || true)"
    if [ "$status" = 200 ]; then
      echo "Already signed in. Key ${saved:0:18}... is in $KEY"
      exit 0
    fi
  fi
fi

# Reuse an unfinished sign-in so running this again continues the same one.
secret=""
if [ -s "$PENDING" ]; then
  read -r started old <"$PENDING" || true
  if [ -n "${old:-}" ] && [ $(($(date +%s) - ${started:-0})) -lt 1800 ]; then secret="$old"; fi
fi
if [ -z "$secret" ]; then
  secret="$(od -An -N32 -tx1 /dev/urandom | tr -d ' \n')"
  printf '%s %s\n' "$(date +%s)" "$secret" >"$PENDING"
fi

request="$(printf '%s' "$secret" | hash)"
code="$(printf '%s' "${request:0:4}-${request:4:4}" | tr 'a-f' 'A-F')"
url="$BASE/developers/connect?request=$request&mode=$MODE"

echo "Approve this sign-in in your browser:"
echo "  $url"
echo "Check that the page shows this code: $code"
if [ -z "${TABI_NO_OPEN:-}" ]; then
  (open "$url" || xdg-open "$url") >/dev/null 2>&1 || true
fi

waited=0
while [ "$waited" -lt "$WAIT" ]; do
  reply="$(printf '{"secret":"%s"}' "$secret" |
    curl -s -w '\n%{http_code}' -X POST -H 'Content-Type: application/json' --data-binary @- "$BASE/api/v1/login" || true)"
  status="${reply##*$'\n'}"
  if [ "$status" = 200 ]; then
    printf '%s' "$reply" | sed -n 's/.*"key":"\(tabi_[a-z]*_[a-f0-9]*\)".*/\1/p' >"$KEY"
    rm -f "$PENDING"
    [ -s "$KEY" ] || { echo "Tabi sent a reply this script could not read."; exit 1; }
    workspace="$(printf '%s' "$reply" | sed -n 's/.*"workspace":"\([^"]*\)".*/\1/p')"
    saved="$(cat "$KEY")"
    echo "Signed in to ${workspace:-your workspace}. A $MODE key (${saved:0:18}...) is saved in $KEY"
    exit 0
  fi
  if [ "$status" != 202 ]; then
    rm -f "$PENDING"
    message="$(printf '%s' "$reply" | sed -n 's/.*"message":"\([^"]*\)".*/\1/p')"
    echo "Sign-in failed: ${message:-Tabi answered $status}"
    exit 1
  fi
  sleep 3
  waited=$((waited + 3))
done

echo "Still waiting for approval. Approve in the browser, then run this again."
exit 2
