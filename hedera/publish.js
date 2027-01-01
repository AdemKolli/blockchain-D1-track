import { Client, AccountId, PrivateKey, TopicMessageSubmitTransaction } from '@hiero-ledger/sdk';
import dotenv from 'dotenv';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

// Find .env and proofs.json next to this file, wherever it is called from
dotenv.config({ path: new URL('.env', import.meta.url) });

export async function publishProof({ recordId, record, fabricTxId }) {
  const key = PrivateKey.fromStringECDSA(process.env.OPERATOR_KEY);
  const client = Client.forTestnet()
    .setOperator(AccountId.fromString(process.env.OPERATOR_ID), key);

  // 1. A secret random salt
  const salt = crypto.randomBytes(16).toString('hex');

  // 2. The fingerprint of record + salt
  const hash = crypto.createHash('sha256').update(record + salt).digest('hex');

  // 3. Send ONLY these fields (never the record or the salt)
  const message = JSON.stringify({ fabricTxId, recordId, hash });
  const response = await new TopicMessageSubmitTransaction({
    topicId: process.env.TOPIC_ID,
    message,
  }).execute(client);

  // 4. Wait for the result
  const receipt = await response.getReceipt(client);
  const sequence = receipt.topicSequenceNumber.toString();

  // 5. Keep the private part on your computer
  const file = new URL('proofs.json', import.meta.url);
  const proofs = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
  proofs.push({ sequence, recordId, fabricTxId, record, salt, hash });
  fs.writeFileSync(file, JSON.stringify(proofs, null, 2));

  console.log('Message number:', sequence);
  console.log('Sent:', message);
  console.log('Transaction ID:', response.transactionId.toString());
  const transactionId = response.transactionId.toString();
  client.close();
  return { sequence, hash, transactionId };
}

// Test with a fake record when you run: node publish.js
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const record = JSON.stringify({
    consentId: 'C-001',
    datasetId: 'DS-12',
    purpose: 'cancer-research',
    status: 'GRANTED',
  });
  const recordId = 'r-' + crypto.randomBytes(4).toString('hex');
  await publishProof({ recordId, record });
}