#!/usr/bin/env bash
# Copies the kit's chaincode and scripts to ~/fabric. Used by setup.sh and upgrade.sh.
set -euo pipefail
KIT=$(cd "$(dirname "$0")/.." && pwd)
SAMPLES=$HOME/fabric/fabric-samples
CC=$SAMPLES/d1-consent/chaincode-javascript
[ -d "$SAMPLES/asset-transfer-basic" ] || { echo "fabric-samples not found in ~/fabric"; exit 1; }
mkdir -p "$CC/lib"
cp "$SAMPLES/asset-transfer-basic/chaincode-javascript/package.json" "$CC/"
cp "$KIT/chaincode/index.js" "$CC/"
cp "$KIT/chaincode/lib/consentContract.js" "$CC/lib/"
cp "$KIT/collections_config.json" "$SAMPLES/d1-consent/"
cp "$KIT"/scripts/{d1-env.sh,d1-demo.sh,check-messages.sh,tamper-test.sh} "$HOME/fabric/"
mkdir -p "$HOME/fabric/hedera"     # code only: an existing .env and proofs.json stay as they are
cp "$KIT"/hedera/{publish.js,check.js,read.js,balance.js,create-topic.js,link.js,package.json,package-lock.json,.env.example,.gitignore} "$HOME/fabric/hedera/"
echo "Files installed in ~/fabric"
