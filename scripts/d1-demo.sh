#!/usr/bin/env bash
# Fabric part of the demo. Run:  bash ~/fabric/d1-demo.sh
source "$HOME/fabric/d1-env.sh"
RUN=$(date +%H%M%S)   # fresh IDs on every run

j() { jq -nc --arg f "$1" '{function:$f, Args:$ARGS.positional}' --args "${@:2}"; }
step() { printf '\n=== %s ===\n' "$1"; read -rp '[Enter] '; }

step "1. Hospital registers a dataset and a consent"
as_hospital
submit "$(j RegisterDataset ds-$RUN demo-hash)"
submit "$(j GrantConsent c-$RUN P-$RUN ds-$RUN cancer-research 2027-12-31T00:00:00Z)"

step "2. Lab logs an access for the right purpose: accepted"
as_lab
submit "$(j LogAccess a-$RUN c-$RUN cancer-research)"

step "3. Lab tries another purpose: refused"
submit "$(j LogAccess b-$RUN c-$RUN marketing)"

step "4. Patient withdraws"
as_hospital
submit "$(j WithdrawConsent c-$RUN)"

step "5. Lab tries again: refused"
as_lab
submit "$(j LogAccess d-$RUN c-$RUN cancer-research)"

step "6. Auditor reads the history"
query "$(j GetConsentHistory c-$RUN)" | jq .

step "7. Hospital stores and reads private patient data"
as_hospital
store_patient "P-$RUN" "Test Patient"
query "$(j ReadPatientMapping P-$RUN)"

step "8. Lab: name denied, hash visible"
as_lab
query "$(j ReadPatientMapping P-$RUN)"
query "$(j GetPatientMappingHash P-$RUN)"

step "9. Hospital shares dataset location and patient count with the lab only"
as_hospital
store_dataset "ds-$RUN" "made-up storage path" 120

step "10. Lab reads them: allowed, it is a member of this collection"
as_lab
query "$(j ReadDatasetDetails ds-$RUN)"
query "$(j GetDatasetDetailsHash ds-$RUN)"
as_hospital
