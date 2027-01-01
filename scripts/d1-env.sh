# Load with:  source ~/fabric/d1-env.sh   (run again in every new terminal)
TN=$HOME/fabric/fabric-samples/test-network
cd "$TN"
export PATH=$TN/../bin:$PATH
export FABRIC_CFG_PATH=$TN/../config/
export CORE_PEER_TLS_ENABLED=true
# Fabric 3.1 prints many [grpc] connection lines by default: keep only their errors
export FABRIC_LOGGING_SPEC=info:grpc=error
export CORE_PEER_LOCALMSPID=Org1MSP
export CORE_PEER_TLS_ROOTCERT_FILE=$TN/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt
export CORE_PEER_MSPCONFIGPATH=$TN/organizations/peerOrganizations/org1.example.com/users/Admin@org1.example.com/msp
export CORE_PEER_ADDRESS=localhost:7051

# write: both orgs endorse, then wait until the block is committed
invoke() {
  peer chaincode invoke -o localhost:7050 --ordererTLSHostnameOverride orderer.example.com \
    --tls --cafile "$TN/organizations/ordererOrganizations/example.com/orderers/orderer.example.com/msp/tlscacerts/tlsca.example.com-cert.pem" \
    -C mychannel -n consent \
    --peerAddresses localhost:7051 --tlsRootCertFiles "$TN/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt" \
    --peerAddresses localhost:9051 --tlsRootCertFiles "$TN/organizations/peerOrganizations/org2.example.com/peers/peer0.org2.example.com/tls/ca.crt" \
    --waitForEvent -c "$1"
}

# read: asks one peer, adds nothing to the chain
query() {
  peer chaincode query -C mychannel -n consent -c "$1"
}

# choose who submits the next commands
as_hospital() { _as 1 7051; }
as_lab() { _as 2 9051; }
_as() {
  local d=$TN/organizations/peerOrganizations/org$1.example.com
  export CORE_PEER_LOCALMSPID=Org$1MSP
  export CORE_PEER_TLS_ROOTCERT_FILE=$d/peers/peer0.org$1.example.com/tls/ca.crt
  export CORE_PEER_MSPCONFIGPATH=$d/users/Admin@org$1.example.com/msp
  export CORE_PEER_ADDRESS=localhost:$2
}

# usage: store_patient P-002 "Made-up Name"
# Sent to the hospital peer only, so the lab never receives the data
store_patient() {
  local json data
  json=$(jq -nc --arg name "$2" --arg salt "$(openssl rand -hex 16)" '{name:$name,salt:$salt}')
  data=$(printf '%s' "$json" | base64 -w0)
  peer chaincode invoke -o localhost:7050 --ordererTLSHostnameOverride orderer.example.com \
    --tls --cafile "$TN/organizations/ordererOrganizations/example.com/orderers/orderer.example.com/msp/tlscacerts/tlsca.example.com-cert.pem" \
    -C mychannel -n consent \
    --peerAddresses localhost:7051 --tlsRootCertFiles "$TN/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt" \
    --transient "{\"patient\":\"$data\"}" \
    --waitForEvent -c "{\"function\":\"StorePatientMapping\",\"Args\":[\"$1\"]}"
}

# usage: store_dataset ds-001 "made-up location" 120
# Sent to both peers: they are both members of this collection
store_dataset() {
  local json data
  json=$(jq -nc --arg loc "$2" --argjson n "$3" --arg salt "$(openssl rand -hex 16)" \
    '{location:$loc,patientCount:$n,salt:$salt}') || return 1
  data=$(printf '%s' "$json" | base64 -w0)
  peer chaincode invoke -o localhost:7050 --ordererTLSHostnameOverride orderer.example.com \
    --tls --cafile "$TN/organizations/ordererOrganizations/example.com/orderers/orderer.example.com/msp/tlscacerts/tlsca.example.com-cert.pem" \
    -C mychannel -n consent \
    --peerAddresses localhost:7051 --tlsRootCertFiles "$TN/organizations/peerOrganizations/org1.example.com/peers/peer0.org1.example.com/tls/ca.crt" \
    --peerAddresses localhost:9051 --tlsRootCertFiles "$TN/organizations/peerOrganizations/org2.example.com/peers/peer0.org2.example.com/tls/ca.crt" \
    --transient "{\"details\":\"$data\"}" \
    --waitForEvent -c "{\"function\":\"StoreDatasetDetails\",\"Args\":[\"$1\"]}"
}

# like invoke, but also saves the txid and the exact record for the Hedera link script
submit() {
  local out txid record
  out=$(invoke "$1" 2>&1)
  printf '%s\n' "$out"
  txid=$(printf '%s\n' "$out" | sed -n 's/.*txid \[\([0-9a-f]*\)\].*/\1/p' | head -n 1)
  record=$(printf '%s\n' "$out" | sed -n 's/.*status:200 *payload:\(".*"\) *$/\1/p' | jq -r .)
  [ -n "$record" ] || return 1
  jq -nc --arg id "$txid" --arg record "$record" '{fabricTxId:$id, record:$record}' >> "$HOME/fabric/handover.jsonl"
}
