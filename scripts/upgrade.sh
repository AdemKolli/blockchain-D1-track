#!/usr/bin/env bash
# For a running network with an older version of the chaincode. Keeps the ledger.
#   bash scripts/upgrade.sh
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
bash "$HERE/install-files.sh"
cd "$HOME/fabric/fabric-samples/test-network"
./network.sh deployCC -ccn consent -ccp ../d1-consent/chaincode-javascript -ccl javascript -ccv 5.0 \
  -cccg ../d1-consent/collections_config.json
