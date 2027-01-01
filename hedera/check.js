import dotenv from 'dotenv';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

dotenv.config({ path: new URL('.env', import.meta.url) });
const readProofs = () =>
  JSON.parse(fs.readFileSync(new URL('proofs.json', import.meta.url), 'utf8'));

// Pass the current record: it is hashed and compared with Hedera
export async function checkProof({ recordId, record }) {
  // 1. Find the salt of the latest proof for this record
  const proof = readProofs().filter((p) => p.recordId === recordId).at(-1);
  if (!proof) return { ok: false, reason: 'No saved proof for this recordId' };

  // 2. Get the published message from the mirror node
  const url = `https://testnet.mirrornode.hedera.com/api/v1/topics/${process.env.TOPIC_ID}/messages?order=desc&limit=100`;
  const { messages = [] } = await (await fetch(url)).json();
  const msg = messages.find((m) => String(m.sequence_number) === proof.sequence);
  if (!msg) return { ok: false, reason: 'Message not found (if just sent, wait a few seconds)' };
  const published = JSON.parse(Buffer.from(msg.message, 'base64').toString());

  // 3. Hash the record you passed and compare
  const hash = crypto.createHash('sha256').update(record + proof.salt).digest('hex');
  const ok = published.recordId === recordId && published.hash === hash;
  return {
    ok,
    reason: ok ? 'unchanged' : 'CHANGED',
    sequence: proof.sequence,
    time: msg.consensus_timestamp,
  };
}

// From the terminal: node check.js   or   node check.js <recordId> '<record>'
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [id, text] = process.argv.slice(2);
  const list = id
    ? [[id, text ?? '']]
    : [...new Map(readProofs().map((p) => [p.recordId, p.record]))];

  for (const [recordId, record] of list) {
    const result = await checkProof({ recordId, record });
    console.log(recordId, result.ok ? '✅' : '❌', result.reason);
  }
}