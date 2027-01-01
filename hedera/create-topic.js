import { Client, AccountId, PrivateKey, TopicCreateTransaction } from '@hiero-ledger/sdk';
import 'dotenv/config';


// ! A topic is your own public message list on Hedera

// ! DON'T RUN IT AGAIN, I ALREDY DID AND STORE IT ON .ENV


// const key = PrivateKey.fromStringECDSA(process.env.OPERATOR_KEY);
// const client = Client.forTestnet().setOperator(AccountId.fromString(process.env.OPERATOR_ID), key);

// const tx = await new TopicCreateTransaction().setSubmitKey(key.publicKey).execute(client);
// const receipt = await tx.getReceipt(client);
// console.log('Topic ID:', receipt.topicId.toString());
// client.close();