#!/usr/bin/env node
/**
 * XORAS X/Twitter Thread Poster
 * Posts a pre-approved thread via Twitter API v2.
 * Requires .env: TWITTER_API_KEY, TWITTER_API_SECRET,
 *               TWITTER_ACCESS_TOKEN, TWITTER_ACCESS_SECRET
 */

import { config } from 'dotenv';
import crypto from 'crypto';
import https from 'https';
import { URL } from 'url';

config();

const TWEETS = [
  `We built something that shouldn't exist yet.\n\nXORAS — sovereign AI, zero cloud, cryptographically signed clinical pipelines, 28-node swarm thinking in parallel.\n\nNo hype. No pitch deck. Just code.\n\n@karpathy @sama @GaryMarcus @ylecun`,

  `The clinical pipeline:\n→ Patient genomic profiles (HLA, GFR, neoantigen)\n→ 3 sovereign neural models (raw matrix math — zero PyTorch/TF)\n→ Cryptographically signed treatment protocols\n→ HMAC-signed + hash-chained to SQLite WAL audit ledger\n\n⚠️ SIMULATION ONLY. Not clinical advice.`,

  `The guard rails aren't external.\n\nThey're built IN.\n\nIntellect. Ethics. Wisdom. Values. Signed receipts. Immutable audit trails. Explainability at every node.\n\nNot because regulation demands it. Because integrity demands it.\n\n@DrEricTopol @zebrahealthai`,

  `MAXX — the intelligence layer:\n→ Local Ollama: apex-prime → llama3.2 → gemma4 fallback chain\n→ 39 grounded commands. Zero hallucinated binaries.\n→ Hardware-backed Ed25519 via macOS Secure Enclave\n→ Behavioral integrity ledger flags drift before it costs a patient`,

  `Built for underserved & rural healthcare first.\n\nThe patients who can't afford an adverse event.\nThe clinics that can't afford a malpractice suit.\nThe communities that get the worst AI and the least recourse.\n\nSBIL was built for them.\n\n@RuralHealthInfo @NACHC`,

  `Grok said this "ventures into high-risk territory."\n\nHe's right the stakes are high.\nHe's wrong that high stakes mean don't build.\n\nSomeone is going to build explainable, signed, auditable AI for oncology.\n\nIt might as well be built right. By people who give a damn.\n\n@grok`,

  `XORAS Systems LLC.\nAPEX Secure Intelligence.\nSovereign. Local. Accountable.\n\nIn oncology, rural health IT, or AI safety research and want to see what's possible without Big Tech?\n\nDMs open. We prove the impossible often.\n\n#AI #HealthcareAI #ResponsibleAI #Oncology #XORAS`
];

function oauthSign(method, url, params, consumerKey, consumerSecret, tokenSecret) {
  const base = [
    method.toUpperCase(),
    encodeURIComponent(url),
    encodeURIComponent(Object.entries(params).sort().map(([k,v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&'))
  ].join('&');
  const signingKey = `${encodeURIComponent(consumerSecret)}&${encodeURIComponent(tokenSecret)}`;
  return crypto.createHmac('sha1', signingKey).update(base).digest('base64');
}

function buildAuthHeader(method, url, body, keys) {
  const oauth = {
    oauth_consumer_key: keys.apiKey,
    oauth_nonce: crypto.randomBytes(16).toString('hex'),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_token: keys.accessToken,
    oauth_version: '1.0'
  };
  const params = { ...oauth, ...(body || {}) };
  oauth.oauth_signature = oauthSign(method, url, params, keys.apiSecret, keys.accessSecret, keys.accessSecret);
  const header = 'OAuth ' + Object.entries(oauth).sort().map(([k,v]) => `${encodeURIComponent(k)}="${encodeURIComponent(v)}"`).join(', ');
  return header;
}

async function postTweet(text, replyToId) {
  const endpoint = 'https://api.twitter.com/2/tweets';
  const keys = {
    apiKey: process.env.TWITTER_API_KEY,
    apiSecret: process.env.TWITTER_API_SECRET,
    accessToken: process.env.TWITTER_ACCESS_TOKEN,
    accessSecret: process.env.TWITTER_ACCESS_SECRET,
  };
  if (!keys.apiKey || !keys.apiSecret || !keys.accessToken || !keys.accessSecret) {
    throw new Error('Missing Twitter API credentials in .env');
  }
  const body = replyToId ? { text, reply: { in_reply_to_tweet_id: replyToId } } : { text };
  const authHeader = buildAuthHeader('POST', endpoint, {}, keys);
  return new Promise((resolve, reject) => {
    const bodyStr = JSON.stringify(body);
    const u = new URL(endpoint);
    const req = https.request({
      hostname: u.hostname, path: u.pathname, method: 'POST',
      headers: { 'Authorization': authHeader, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(bodyStr) }
    }, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => { try { resolve(JSON.parse(d)); } catch { resolve(d); } });
    });
    req.on('error', reject);
    req.write(bodyStr);
    req.end();
  });
}

async function main() {
  console.log('[XORAS] Starting X thread post sequence...');
  let lastId = null;
  for (let i = 0; i < TWEETS.length; i++) {
    try {
      const result = await postTweet(TWEETS[i], lastId);
      if (result?.data?.id) {
        lastId = result.data.id;
        console.log(`[✓] Tweet ${i+1}/${TWEETS.length} posted. ID: ${lastId}`);
      } else {
        console.error(`[✗] Tweet ${i+1} failed:`, JSON.stringify(result));
        process.exit(1);
      }
      // Rate limit buffer between tweets
      if (i < TWEETS.length - 1) await new Promise(r => setTimeout(r, 2000));
    } catch (e) {
      console.error(`[✗] Error on tweet ${i+1}:`, e.message);
      process.exit(1);
    }
  }
  console.log('[XORAS] Thread posted successfully. ✓');
}

main();
