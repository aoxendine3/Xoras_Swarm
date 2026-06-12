#!/usr/bin/env node
/**
 * MAXX Social Traction Engine
 * Pipeline: Local LLM Scripting -> Local/ElevenLabs TTS -> Whisper Sync -> FFmpeg Video Compiler
 */

import fs from 'fs';
import path from 'path';
import { execSync, spawnSync } from 'child_process';
import http from 'http';
import { config } from 'dotenv';

config({ path: path.join(process.cwd(), '.env') });

const OUT_DIR = path.join(process.cwd(), 'scripts/social_factory/output');
if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

// Configuration
const TOPIC = process.argv[2] || "How Sub-Sentry saves you $500 a year by hunting down dead subscriptions automatically.";
const MODEL = "llama3.2";
const AUDIO_OUT = path.join(OUT_DIR, 'voiceover.wav'); // WAV needed for Whisper
const VIDEO_OUT = path.join(OUT_DIR, 'final_short.mp4');

// Utility for logging
function log(msg) { console.log(`[MAXX FACTORY] ${msg}`); }

// 1. Scriptwriter (Ollama)
async function generateScript(topic) {
    log(`Generating script for topic: "${topic}"...`);
    const prompt = `You are an expert TikTok/Shorts scriptwriter. Write a fast-paced, high-retention 30-second script about: ${topic}. 
    CRITICAL RULE: Output ONLY the spoken words. NO visual directions. NO hashtags. NO notes at the end. ONLY the exact script.`;
    
    const body = JSON.stringify({ model: MODEL, prompt, stream: false });
    
    return new Promise((resolve, reject) => {
        const req = http.request({
            hostname: '127.0.0.1', port: 11434, path: '/api/generate', method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
        }, res => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                let text = JSON.parse(data).response.trim();
                // Sanitize output: remove anything in parentheses, brackets, or starting with "Note:"
                text = text.replace(/\([^)]*\)/g, '').replace(/\[[^\]]*\]/g, '').replace(/Note:.*/gi, '').trim();
                // Also remove literal quotes if it wraps the whole thing
                if (text.startsWith('"') && text.endsWith('"')) {
                    text = text.slice(1, -1).trim();
                }
                resolve(text);
            });
        });
        req.on('error', () => {
            log(`[WARNING] Ollama not reachable. Using fallback script.`);
            resolve("Stop paying for subscriptions you forgot about. Sub-Sentry is an AI agent that hunts down your dead subscriptions and cancels them automatically. It saves the average user 500 dollars a year. Click the link in bio to secure your wallet.");
        });
        req.write(body);
        req.end();
    });
}

// 2. Voiceover (TTS - ElevenLabs Mastered)
async function generateVoiceover(scriptText) {
    log(`Generating Premium Voiceover via ElevenLabs...`);
    const apiKey = process.env.ELEVENLABS_API_KEY;
    const voiceId = process.env.ELEVENLABS_VOICE_ID || 'pNInz6obpgDQGcFmaJcg'; // Default premium voice
    
    if (apiKey && apiKey !== '') {
        try {
            const fetch = (await import('node-fetch')).default || globalThis.fetch;
            const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`, {
                method: 'POST',
                headers: {
                    'xi-api-key': apiKey,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    text: scriptText,
                    model_id: 'eleven_turbo_v2_5',
                    voice_settings: { stability: 0.5, similarity_boost: 0.75 }
                })
            });
            
            if (!res.ok) {
                const text = await res.text();
                throw new Error(`ElevenLabs API Error: ${res.status} - ${text}`);
            }
            
            const buffer = await res.arrayBuffer();
            const mp3Path = path.join(OUT_DIR, 'temp.mp3');
            fs.writeFileSync(mp3Path, Buffer.from(buffer));
            
            // Convert MP3 to 16kHz WAV for Whisper
            execSync(`ffmpeg -y -i "${mp3Path}" -ar 16000 -ac 1 -c:a pcm_s16le "${AUDIO_OUT}"`, { stdio: 'ignore' });
            fs.unlinkSync(mp3Path);
            log(`✅ ElevenLabs Voiceover saved to ${AUDIO_OUT}`);
            return;
        } catch (e) {
            log(`[WARNING] ElevenLabs failed (${e.message}). Falling back to Mac TTS...`);
        }
    } else {
        log(`[WARNING] No ElevenLabs API Key found in .env. Falling back to Mac TTS...`);
    }

    // Fallback directly to native Mac TTS
    try {
        const aiffPath = path.join(OUT_DIR, 'temp.aiff');
        execSync(`say -o "${aiffPath}" "${scriptText.replace(/"/g, '\\"')}"`);
        execSync(`ffmpeg -y -i "${aiffPath}" -ar 16000 -ac 1 -c:a pcm_s16le "${AUDIO_OUT}"`, { stdio: 'ignore' });
        fs.unlinkSync(aiffPath);
        log(`Voiceover saved to ${AUDIO_OUT}`);
    } catch (e) {
        log(`[ERROR] TTS failed: ${e.message}`);
        process.exit(1);
    }
}

// 3. Subtitle Sync (Whisper)
function generateSubtitles() {
    log(`Transcribing audio for perfectly synced subtitles using Whisper...`);
    try {
        // whisper outputs a .srt or .vtt file
        execSync(`whisper "${AUDIO_OUT}" --model base --output_format srt --output_dir "${OUT_DIR}" --language en`, { stdio: 'ignore' });
        log(`Subtitles generated successfully.`);
    } catch (e) {
        log(`[ERROR] Whisper transcription failed: ${e.message}`);
        log(`Make sure whisper is installed: brew install whisper-cpp or pip install openai-whisper`);
        process.exit(1);
    }
}

// 4. Video Compiler (FFmpeg)
function compileVideo() {
    log(`Compiling final video...`);
    const srtFile = 'voiceover.srt';
    const audioFile = 'voiceover.wav';
    const videoFile = 'final_short.mp4';
    
    try {
        // We use the AI-generated background image (bg.png) and loop it for the duration of the audio.
        const cmd = `ffmpeg -y -loop 1 -i "bg.png" -i "${audioFile}" -shortest -c:v libx264 -tune stillimage -c:a aac -b:a 192k -pix_fmt yuv420p -strict experimental "${videoFile}"`;
        
        execSync(cmd, { stdio: 'ignore', cwd: OUT_DIR });
        log(`✅ SUCCESS! Final video compiled at: ${path.join(OUT_DIR, videoFile)}`);
        log(`✅ Subtitles ready for upload at: ${path.join(OUT_DIR, srtFile)}`);
    } catch (e) {
        log(`[ERROR] FFmpeg compilation failed: ${e.message}`);
    }
}

async function main() {
    console.log(`\n=== 🚀 MAXX SOCIAL TRACTION ENGINE ===\n`);
    const script = await generateScript(TOPIC);
    console.log(`\n[SCRIPT GENERATED]:\n"${script}"\n`);
    
    await generateVoiceover(script);
    generateSubtitles();
    compileVideo();
}

main();
