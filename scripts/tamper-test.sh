#!/usr/bin/env bash
# Tamper test: a record changed by one word must no longer match Hedera.
#   bash ~/fabric/tamper-test.sh
source "$HOME/fabric/d1-env.sh" >/dev/null
as_hospital
cd "$HOME/fabric/hedera"

# the latest consent that was published
id=$(jq -r '[.[] | select(.recordId | startswith("c-"))] | last | .recordId' proofs.json)
record=$(query "{\"Args\":[\"ReadConsent\",\"$id\"]}") || exit 1

printf '\n1. The real record from Fabric\n%s\n' "$record"
node check.js "$id" "$record"

forged=${record/WITHDRAWN/GRANTED}
[ "$forged" = "$record" ] && forged=${record/GRANTED/WITHDRAWN}
printf '\n2. A forged copy, with the status changed\n%s\n' "$forged"
node check.js "$id" "$forged"
