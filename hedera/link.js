// R3 link script: publishes every new Fabric result to the Hedera topic.
// Lives in ~/fabric/hedera next to publish.js (R2).
//   node link.js           publish what is new, then stop
//   node link.js --watch   keep running and publish each new transaction
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { publishProof } from './publish.js';

const HANDOVER = path.join(os.homedir(), 'fabric', 'handover.jsonl'); // written by `submit`
const PROOFS = new URL('proofs.json', import.meta.url);               // written by publishProof

async function publishNew() {
  if (!fs.existsSync(HANDOVER)) return 0;
  const proofs = fs.existsSync(PROOFS) ? JSON.parse(fs.readFileSync(PROOFS, 'utf8')) : [];
  const done = new Set(proofs.map((p) => p.fabricTxId));
  let sent = 0;

  for (const line of fs.readFileSync(HANDOVER, 'utf8').split('\n')) {
    let entry, data;
    try {
      entry = JSON.parse(line);
      data = JSON.parse(entry.record);
    } catch {
      continue; // empty or half-written line
    }
    const { fabricTxId, record } = entry;
    const recordId = data.logId ?? data.consentId ?? data.datasetId;
    if (!fabricTxId || !recordId || done.has(fabricTxId)) continue;

    await publishProof({ recordId, record, fabricTxId });
    done.add(fabricTxId);
    sent++;
  }
  return sent;
}

if (process.argv.includes('--watch')) {
  console.log('Watching', HANDOVER, '(Ctrl+C to stop)');
  for (;;) {
    await publishNew();
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
} else {
  console.log(`${await publishNew()} new proof(s) published`);
}
