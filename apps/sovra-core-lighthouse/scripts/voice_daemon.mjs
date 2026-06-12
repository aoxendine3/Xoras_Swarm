#!/usr/bin/env node
/**
 * MAXX Voice Daemon
 * Tails the Antigravity transcript and streams responses to TTS automatically.
 */

import { spawn } from 'child_process';
import { speak } from './maxx_speak.mjs';

// The conversation ID should be passed as the first argument, or default to the current active one.
const conversationId = process.argv[2] || '5f113204-5ecc-4efe-baf7-afbc1f579bd6';
const logPath = `/Users/ajoxendine68/.gemini/antigravity/brain/${conversationId}/.system_generated/logs/transcript.jsonl`;

console.log(`[DAEMON] Starting Voice Daemon. Listening to logs at: ${logPath}`);

const tail = spawn('tail', ['-F', '-n', '0', logPath]);

let isSpeaking = false;
let queue = [];

async function processQueue() {
  if (isSpeaking || queue.length === 0) return;
  
  isSpeaking = true;
  const text = queue.shift();
  
  try {
    console.log(`[DAEMON] Triggering TTS for: "${text.substring(0, 50)}..."`);
    await speak(text);
  } catch (err) {
    console.error(`[DAEMON] Error speaking text:`, err);
  } finally {
    isSpeaking = false;
    processQueue();
  }
}

tail.stdout.on('data', (data) => {
  const lines = data.toString().split('\n').filter(l => l.trim() !== '');
  
  for (const line of lines) {
    try {
      const parsed = JSON.parse(line);
      // We only want the completed textual responses from the model.
      if (parsed.source === 'MODEL' && parsed.type === 'PLANNER_RESPONSE' && parsed.content) {
        // Simple Markdown strip (remove markdown links and bold formatting)
        let cleanText = parsed.content
          .replace(/\[([^\]]+)\]\(file:\/\/[^\)]+\)/g, '$1') // Strip file links, keep text
          .replace(/\*\*(.*?)\*\*/g, '$1') // Strip bold
          .replace(/`([^`]+)`/g, '$1') // Strip code blocks
          .trim();
        
        if (cleanText.length > 0) {
          queue.push(cleanText);
          processQueue();
        }
      }
    } catch (e) {
      // Ignore parsing errors for partial lines or malformed JSON
    }
  }
});

tail.stderr.on('data', (data) => {
  console.error(`[DAEMON] Tail Error: ${data.toString()}`);
});

tail.on('close', (code) => {
  console.log(`[DAEMON] Tail process exited with code ${code}`);
});

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n[DAEMON] Shutting down...');
  tail.kill();
  process.exit(0);
});
