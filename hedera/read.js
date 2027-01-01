import 'dotenv/config';

const url = `https://testnet.mirrornode.hedera.com/api/v1/topics/${process.env.TOPIC_ID}/messages`;
const { messages } = await (await fetch(url)).json();

for (const m of messages) {
  const text = Buffer.from(m.message, 'base64').toString();
  console.log(m.sequence_number, m.consensus_timestamp, text);
}