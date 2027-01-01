import { Client, AccountId, PrivateKey, MirrorNodeAccountBalanceQuery } from '@hiero-ledger/sdk';
import 'dotenv/config';


// ! THIS FILE IS JUST TO CONFIRM THE CONNECTION 


const id = AccountId.fromString(process.env.OPERATOR_ID);
const key = PrivateKey.fromStringECDSA(process.env.OPERATOR_KEY);
const client = Client.forTestnet().setOperator(id, key);

const balance = await new MirrorNodeAccountBalanceQuery().setAccountId(id).execute(client);
console.log('Balance:', balance.hbars.toString());
client.close();