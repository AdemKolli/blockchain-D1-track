#!/usr/bin/env bash
# First-time setup on a NEW laptop. Needs: git curl jq openssl, and Docker running without sudo.
#   bash scripts/setup.sh
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)

for tool in git curl jq openssl docker; do
  command -v "$tool" >/dev/null || { echo "Missing: $tool (see the guide, section 'Run it')"; exit 1; }
done
docker info >/dev/null 2>&1 || { echo "Docker is not reachable without sudo (see the guide)"; exit 1; }
if [ -n "$(docker ps -aq -f name=peer0.org1.example.com)" ]; then
  echo "A test network already exists on this laptop. Nothing was changed."
  echo "To add the newest chaincode to it:  bash scripts/upgrade.sh"
  exit 1
fi

mkdir -p "$HOME/fabric" && cd "$HOME/fabric"
if [ ! -d fabric-samples/bin ]; then
  curl -sSLO https://raw.githubusercontent.com/hyperledger/fabric/main/scripts/install-fabric.sh
  chmod +x install-fabric.sh
  ./install-fabric.sh -f 3.1.6 docker binary samples
fi
bash "$HERE/install-files.sh"

cd "$HOME/fabric/fabric-samples/test-network"
./network.sh up createChannel
./network.sh deployCC -ccn consent -ccp ../d1-consent/chaincode-javascript -ccl javascript -ccv 5.0 \
  -cccg ../d1-consent/collections_config.json
echo
echo "Ready. Next:  bash ~/fabric/d1-demo.sh"
