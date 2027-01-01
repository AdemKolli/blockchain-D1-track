# A Hospital-AI Consent Ledger

Fabric + Hedera Mini-Project, Track D, Team D1.

A hospital lets an AI research lab use patient-derived datasets. Patients consent to one purpose until an expiry date and may withdraw. The ledger records which consent covered each logged access.

## Team

| Role | Responsibility                       | Member                   |
| ---- | ------------------------------------ | ------------------------ |
| R1   | Fabric operator (network, chaincode) | Adem KOLLI               |
| R2   | Hedera developer (topic, publishing) | Amdjed MRAH              |
| R3   | Integrator and tester (link, checks) | Amdjed BOUZID            |
| R4   | Architect and report lead            | Amar Abdeldjalil BOUAKAZ |

## What is in it

- **Fabric 3.1.6** test-network: two organisations (hospital = Org1, AI lab = Org2), one Raft orderer, channel `mychannel`.
- **Chaincode** `consent` (JavaScript). `LogAccess` is accepted only for the lab, with a granted, unexpired consent for the same purpose.
- **Private data:** `hospitalCollection` (hospital only) and `hospitalLabCollection` (hospital and lab).
- **Hedera:** testnet topic [0.0.12047021](https://hashscan.io/testnet/topic/0.0.12047021). Each message holds a Fabric transaction ID, a record ID and a salted hash.

| Folder                                      | Content                                                                                       |
| ------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `chaincode/`, `collections_config.json` | smart contract and private collections                                                        |
| `scripts/`                                | setup, demo, checks, tamper test                                                              |
| `hedera/`                                 | topic, publish, read and check scripts (R2), plus `link.js`, which publishes Fabric results |
| `report/`                                 | report (PDF and LaTeX source)                                                                 |

## Run it

Needs git, curl, jq, openssl, Node.js with npm, and Docker running without sudo.

1. Start the network and deploy the chaincode: `bash scripts/setup.sh`
2. Add your Hedera testnet account: `cd ~/fabric/hedera`, `cp .env.example .env`, fill it in, then `npm install`. For a new topic, remove the comment marks in `create-topic.js`, run `node create-topic.js`, and put the printed ID in `.env`.
3. Demo (press Enter between steps): `bash ~/fabric/d1-demo.sh`
4. Publish the results: `cd ~/fabric/hedera && node link.js`
5. Compare the topic with Fabric: `bash ~/fabric/check-messages.sh hedera`
6. Tamper test: `bash ~/fabric/tamper-test.sh`

If the topic also holds messages from a deleted ledger, give the first message to check (ours: `check-messages.sh hedera 19`). Checking a message needs its salt, which only the publisher has in `proofs.json`.

Never commit `.env` or `proofs.json`.

## Tested

1 January 2027, Debian 13, Fabric 3.1.6: demo, publishing, check (8 checked, 0 problems) and tamper test. `scripts/setup.sh` has not been run on a fresh laptop.
