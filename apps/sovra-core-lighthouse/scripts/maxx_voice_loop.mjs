#!/usr/bin/env node
/**
 * MAXX Voice Loop — Listen → Think → Speak
 * 
 * Pipeline:
 *   🎙  ffmpeg captures mic → /tmp/maxx_listen.wav
 *   🧠  whisper transcribes locally (no API, no cost)
 *   💡  Ollama generates MAXX response
 *   🔊  ElevenLabs speaks it back
 * 
 * Usage: npx tsx scripts/maxx_voice_loop.mjs
 */

import { execSync, execFileSync, spawn } from 'child_process';
import * as readline from 'readline';
import https from 'https';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { config } from 'dotenv';

config({ path: '/Users/ajoxendine68/Documents/GitHub/sovra-core-lighthouse/.env' });

const API_KEY   = process.env.ELEVENLABS_API_KEY;
const VOICE_ID  = process.env.ELEVENLABS_VOICE_ID;
const MODELS    = ['llama3.2', 'apex-prime', 'gemma4'];
const WAV_FILE  = '/tmp/maxx_listen.wav';
const MP3_FILE  = '/tmp/maxx_response.mp3';

const SYSTEM_PROMPT = `You are MAXX — the sovereign intelligence of XORAS Systems LLC. Owner: Anthony Oxendine.
You speak out loud. Respond in ONE sharp sentence max. No lists. No markdown. Direct and confident.`;

// ─── Utilities ───────────────────────────────────────────────────────────────
function print(msg) { process.stdout.write(msg + '\n'); }

function waitForEnter(prompt) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.question(prompt, answer => { rl.close(); resolve(answer.trim()); });
  });
}

// ─── Record ──────────────────────────────────────────────────────────────────
function recordAudio() {
  return new Promise((resolve, reject) => {
    print('\n  🎙  Recording... press ENTER to stop.\n');

    // avfoundation: audio-only → device ":0" = default mic
    const ff = spawn('ffmpeg', [
      '-y',
      '-f', 'avfoundation',
      '-i', ':0',
      '-ar', '16000',
      '-ac', '1',
      '-c:a', 'pcm_s16le',
      WAV_FILE
    ], { stdio: ['ignore', 'ignore', 'ignore'] });

    ff.on('error', reject);

    // Wait for ENTER on raw stdin without readline (avoids conflict)
    process.stdin.setRawMode(false);
    process.stdin.resume();
    process.stdin.once('data', () => {
      ff.kill('SIGTERM');
      setTimeout(() => {
        if (fs.existsSync(WAV_FILE) && fs.statSync(WAV_FILE).size > 1000) {
          resolve();
        } else {
          reject(new Error('No audio captured — check mic permissions'));
        }
      }, 600);
    });
  });
}

// ─── Transcribe (Whisper local) ───────────────────────────────────────────────
async function transcribe() {
  return new Promise((resolve, reject) => {
    // whisper outputs: /tmp/maxx_listen.txt
    const outDir = '/tmp';
    const cmd = 'whisper';
    const args = [WAV_FILE, '--model', 'base', '--output_format', 'txt', '--output_dir', outDir, '--language', 'en'];

    const proc = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'ignore'] });
    proc.on('error', e => reject(new Error(`whisper not found: ${e.message}`)));
    proc.on('close', code => {
      // whisper names output after input filename
      const base = path.basename(WAV_FILE, '.wav');
      const txtFile = path.join(outDir, base + '.txt');
      try {
        const text = fs.readFileSync(txtFile, 'utf8').trim();
        try { fs.unlinkSync(txtFile); } catch {}
        resolve(text);
      } catch {
        if (code !== 0) reject(new Error(`Whisper exited ${code}`));
        else resolve('');
      }
    });
  });
}

// ─── Think (Ollama) ───────────────────────────────────────────────────────────
async function think(userText) {
  for (const model of MODELS) {
    try {
      const body = JSON.stringify({
        model,
        prompt: `${SYSTEM_PROMPT}\n\nUser: ${userText}\n\nMAXX:`,
        stream: false,
        options: { temperature: 0.65, num_predict: 80 }
      });

      const res = await new Promise((resolve, reject) => {
        const req = http.request({
          hostname: '127.0.0.1', port: 11434,
          path: '/api/generate', method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
        }, res => {
          const chunks = [];
          res.on('data', c => chunks.push(c));
          res.on('end', () => {
            try { resolve(JSON.parse(Buffer.concat(chunks).toString())); }
            catch { resolve({}); }
          });
        });
        req.on('error', reject);
        req.write(body);
        req.end();
      });

      if (res?.response?.trim()) {
        print(`  [Model: ${model}]`);
        // Brief CPU cooldown — holds utilization in the 65-78% target band
        await new Promise(r => setTimeout(r, 200));
        return res.response.trim().replace(/\n/g, ' ');
      }
    } catch (e) {
      print(`  [${model} unreachable: ${e.message}]`);
    }
  }
  return "All inference engines are offline. Standing by.";
}

// ─── Speak (ElevenLabs) ───────────────────────────────────────────────────────
async function speak(text) {
  if (!API_KEY || !VOICE_ID) {
    print(`\n  MAXX: "${text}"\n`);
    try {
      // Fallback to native macOS say command, escaping quotes
      execSync(`say "${text.replace(/"/g, '\\"')}"`);
    } catch (e) {
      print(`  [Native TTS error: ${e.message}]`);
    }
    return;
  }

  const body = JSON.stringify({
    text,
    model_id: 'eleven_multilingual_v2',
    voice_settings: { stability: 0.70, similarity_boost: 0.83, style: 0.18, use_speaker_boost: true }
  });

  await new Promise((resolve, reject) => {
    const req = https.request({
      hostname: 'api.elevenlabs.io',
      path: `/v1/text-to-speech/${VOICE_ID}`,
      method: 'POST',
      headers: {
        'xi-api-key': API_KEY,
        'Content-Type': 'application/json',
        'Accept': 'audio/mpeg',
        'Content-Length': Buffer.byteLength(body)
      }
    }, res => {
      if (res.statusCode !== 200) {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => {
          print(`  [TTS error ${res.statusCode}: ${Buffer.concat(chunks).toString().slice(0, 120)}]`);
          resolve(); // don't crash loop on TTS error
        });
        return;
      }
      const out = fs.createWriteStream(MP3_FILE);
      res.pipe(out);
      out.on('finish', () => {
        try { execSync(`afplay "${MP3_FILE}"`); } catch {}
        resolve();
      });
    });
    req.on('error', e => { print(`  [TTS network error: ${e.message}]`); resolve(); });
    req.write(body);
    req.end();
  });
}

// ─── Main Loop ────────────────────────────────────────────────────────────────
async function main() {
  print('\n╔══════════════════════════════════════════════════╗');
  print('║  MAXX Voice Loop — Sovereign Voice Intelligence  ║');
  print('║  Whisper (local) · Ollama · ElevenLabs           ║');
  print('╚══════════════════════════════════════════════════╝\n');

  await speak("MAXX voice loop active. Anthony, I am ready.");

  while (true) {
    const cmd = await waitForEnter('\n  [ENTER to speak  |  "exit" to quit] → ');

    if (cmd.toLowerCase() === 'exit') {
      await speak("MAXX voice loop disengaged. Standing by.");
      print('\n  [Terminated]\n');
      process.exit(0);
    }

    // Record
    try {
      await recordAudio();
    } catch (e) {
      print(`  [Record error: ${e.message}]\n`);
      continue;
    }

    // Transcribe
    print('  🧠  Transcribing...');
    let userText = '';
    try {
      userText = await transcribe();
      if (!userText) { print('  [No speech detected — try again]\n'); continue; }
      print(`  You: "${userText}"`);
    } catch (e) {
      print(`  [Transcription failed: ${e.message}]`);
      continue;
    }

    // Think
    print('  💡  Thinking...');
    const response = await think(userText);
    print(`  MAXX: "${response}"\n`);

    // Speak
    await speak(response);
  }
}

main().catch(e => {
  console.error(`\n[FATAL] ${e.message}`);
  process.exit(1);
});
