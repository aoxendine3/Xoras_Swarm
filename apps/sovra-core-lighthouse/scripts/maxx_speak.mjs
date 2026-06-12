#!/usr/bin/env node
/**
 * MAXX TTS Engine — ElevenLabs Text-to-Speech
 * Usage: node scripts/maxx_speak.mjs "Your text here"
 *        MAXX_VOICE="Your text" node scripts/maxx_speak.mjs
 */

import https from 'https';
import fs from 'fs';
import { execSync } from 'child_process';
import { config } from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
config({ path: path.join(__dirname, '../.env') });

const API_KEY   = process.env.ELEVENLABS_API_KEY;
const VOICE_ID  = process.env.ELEVENLABS_VOICE_ID;

// ElevenLabs voice settings — tuned for MAXX
const VOICE_SETTINGS = {
  stability:         0.55,
  similarity_boost:  0.75,
  style:             0.0,
  use_speaker_boost: true,
};

const MODEL_ID = 'eleven_multilingual_v2';

function speak(text) {
  return new Promise((resolve, reject) => {
    if (!API_KEY)  return reject(new Error('ELEVENLABS_API_KEY not set in .env'));
    if (!VOICE_ID) return reject(new Error('ELEVENLABS_VOICE_ID not set in .env — paste your Voice ID first'));

    const body = JSON.stringify({
      text,
      model_id: MODEL_ID,
      voice_settings: VOICE_SETTINGS,
    });

    const req = https.request({
      hostname: 'api.elevenlabs.io',
      path: `/v1/text-to-speech/${VOICE_ID}`,
      method: 'POST',
      headers: {
        'xi-api-key':     API_KEY,
        'Content-Type':   'application/json',
        'Accept':         'audio/mpeg',
        'Content-Length': Buffer.byteLength(body),
      },
    }, res => {
      if (res.statusCode !== 200) {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => reject(new Error(`ElevenLabs ${res.statusCode}: ${Buffer.concat(chunks).toString().slice(0, 300)}`)));
        return;
      }
      const outPath = '/tmp/maxx_speech.mp3';
      const out = fs.createWriteStream(outPath);
      res.pipe(out);
      out.on('finish', () => {
        try {
          execSync(`afplay "${outPath}"`);  // macOS native audio playback
          resolve(outPath);
        } catch (e) {
          reject(new Error(`Audio playback failed: ${e.message}`));
        }
      });
    });

    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// CLI usage
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = process.argv[2] || process.env.MAXX_VOICE || 'MAXX online. XORAS Systems LLC — sovereign, local, accountable. Awaiting your directive.';
  console.log(`[MAXX TTS] Speaking: "${text.slice(0, 60)}..."`);
  speak(text)
    .then(path => console.log(`[✓] Audio played. File: ${path}`))
    .catch(e  => { console.error(`[✗] ${e.message}`); process.exit(1); });
}

export { speak };
