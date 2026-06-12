import { Keypair, Connection, clusterApiUrl, LAMPORTS_PER_SOL } from '@solana/web3.js';
import * as dotenv from 'dotenv';
import path from 'path';
import bs58 from 'bs58';

dotenv.config({ path: '.env.local' });

async function auditSolana() {
    const privKey = process.env.SOLANA_PRIVATE_KEY;
    if (!privKey || privKey === 'REDACTED_AND_ROTATED') {
        console.error('[AUDIT]: No valid SOLANA_PRIVATE_KEY found in .env.local.');
        return;
    }

    try {
        let secretKey;
        if (privKey.includes('[')) {
            secretKey = Uint8Array.from(JSON.parse(privKey));
        } else {
            secretKey = bs58.decode(privKey);
        }

        const keypair = Keypair.fromSecretKey(secretKey);
        const address = keypair.publicKey.toBase58();
        console.log(`[AUDIT]: Found Institutional Wallet Address: ${address}`);

        const connection = new Connection(clusterApiUrl('mainnet-beta'));
        const balance = await connection.getBalance(keypair.publicKey);
        console.log(`[AUDIT]: Current Balance: ${balance / LAMPORTS_PER_SOL} SOL`);

    } catch (err: any) {
        console.error('[AUDIT_FAULT]:', err.message);
    }
}

auditSolana();
