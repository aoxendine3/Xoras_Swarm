import axios from 'axios';
import * as dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

async function deepTraceSolana() {
    const apiKey = process.env.HELIUS_API_KEY;
    if (!apiKey) {
        console.error('[FORENSIC]: HELIUS_API_KEY MISSING. Deep Trace Stalled.');
        return;
    }

    const url = `https://mainnet.helius-rpc.com/?api-key=${apiKey}`;
    const addressesToWatch = [
        '232kdKzcr7WhhLA38kxmr5ajVQAvt9i16GQZQyVDVP1a', // Known Rebate Address
        '7nE9G6v2WqXF1e4f4r3wQ8zVzE8m8N9X' // Searching for other patterns
    ];

    console.log(`--- [Vanguard_FORENSIC]: INITIATING DEEP CHAIN TRACE ---`);
    
    try {
        // Search for recent assets related to the Helius account
        const response = await axios.post(url, {
            jsonrpc: "2.0",
            id: "my-id",
            method: "getAssetsByOwner",
            params: {
                ownerAddress: addressesToWatch[0],
                page: 1,
                limit: 10
            }
        });

        console.log('[Forensic] Asset Scan Results:', JSON.stringify(response.data.result, null, 2));

        // Check for any transaction history on the RPC node itself
        const txResponse = await axios.post(url, {
            jsonrpc: "2.0",
            id: "my-id",
            method: "getSlot"
        });
        console.log(`[Forensic] Node Connection Verified. Current Slot: ${txResponse.data.result}`);

    } catch (err: any) {
        console.error('[Forensic_Fault]:', err.message);
    }
}

deepTraceSolana();
