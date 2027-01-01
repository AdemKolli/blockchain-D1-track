#!/usr/bin/env bash
# Recomputes every hash from the Fabric ledger and compares it with what was published.
#   bash ~/fabric/check-messages.sh                 same as "hedera"
#   bash ~/fabric/check-messages.sh 0.0.1234567     checks a Hedera testnet topic
#   bash ~/fabric/check-messages.sh hedera          checks R2's topic (~/fabric/hedera)
#   bash ~/fabric/check-messages.sh hedera 19       starts at message 19 (older ones belong
#                                                   to a ledger that was deleted)
set -uo pipefail
SRC=${1:-hedera}
FROM=${2:-1}
[[ $FROM =~ ^[0-9]+$ ]] || { echo "Usage: check-messages.sh [hedera|TOPIC_ID] [first message number]"; exit 1; }
[ -f "$SRC" ] && SRC=$(realpath "$SRC")     # d1-env.sh changes folder
source "$HOME/fabric/d1-env.sh" >/dev/null
as_hospital
SALTS=$HOME/fabric/salts.jsonl
if [ "$SRC" = hedera ]; then          # topic ID from R2's .env, salts from proofs.json
  H=$HOME/fabric/hedera
  SRC=$(sed -n 's/^TOPIC_ID=//p' "$H/.env" | tr -d "\"' \r")
  SALTS=$(mktemp)
  trap 'rm -f "$SALTS"' EXIT
  jq -c '.[] | {fabricTxId, salt}' "$H/proofs.json" > "$SALTS" || exit 1
fi

read_messages() {
  if [[ $SRC =~ ^0\.0\.[0-9]+$ ]]; then
    local base=https://testnet.mirrornode.hedera.com
    local next="/api/v1/topics/$SRC/messages?limit=100&sequencenumber=gte:$FROM" page
    while [ -n "$next" ]; do
      page=$(curl -sSf "$base$next") || { echo "Mirror node request failed" >&2; return 1; }
      jq -r '.messages[].message | @base64d' <<<"$page"
      next=$(jq -r '.links.next // empty' <<<"$page")
    done
  else
    cat "$SRC"
  fi
}

# every ledger record that could belong to this message
candidates() {
  query "{\"Args\":[\"GetConsentHistory\",\"$1\"]}" 2>/dev/null |
    jq -c --arg t "$2" '.[] | select(.txId==$t) | .record'
  query "{\"Args\":[\"ReadAccessLog\",\"$1\"]}" 2>/dev/null
  query "{\"Args\":[\"ReadDataset\",\"$1\"]}" 2>/dev/null
}

messages=$(read_messages) || exit 1
total=0; bad=0
while IFS= read -r line; do
  msg=$(jq -c 'select(type=="object" and has("fabricTxId") and has("hash"))' <<<"$line" 2>/dev/null)
  [ -n "$msg" ] || continue                                  # e.g. a "hello world" test message
  id=$(jq -r .recordId <<<"$msg"); txid=$(jq -r .fabricTxId <<<"$msg"); want=$(jq -r .hash <<<"$msg")
  [[ $id =~ ^[A-Za-z0-9._-]+$ ]] || { echo "SKIP (unexpected id)"; continue; }
  total=$((total+1))
  salts=$(jq -r --arg t "$txid" 'select(.fabricTxId==$t) | .salt' "$SALTS")
  result=MISMATCH
  [ -n "$salts" ] || result="NO SALT"
  if [ -n "$salts" ]; then
    records=$(candidates "$id" "$txid")
    for salt in $salts; do
      while IFS= read -r record; do
        [ -n "$record" ] || continue
        got=$(printf '%s%s' "$record" "$salt" | sha256sum | cut -d' ' -f1)
        [ "$got" = "$want" ] && result=OK
      done <<<"$records"
    done
  fi
  [ "$result" = OK ] || bad=$((bad+1))
  printf '%-9s %-14s tx %s...\n' "$result" "$id" "${txid:0:12}"
done <<<"$messages"
echo "$total checked, $bad problem(s)"
[ "$total" -gt 0 ] && [ "$bad" -eq 0 ]
