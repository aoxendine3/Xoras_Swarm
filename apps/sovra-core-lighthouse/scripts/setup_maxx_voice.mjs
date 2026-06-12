#!/usr/bin/env node
/**
 * MAXX Voice Setup — ElevenLabs Voice Design API (2025)
 * Endpoint: POST /v1/text-to-voice/design → POST /v1/text-to-voice
 */

import https from 'https';

const API_KEY = process.env.ELEVENLABS_API_KEY;

const VOICE_PROMPT = `A male voice, mid-to-deep register, smooth and precisely controlled. Not booming — measured. The kind of voice that commands a room without raising volume. Naturally resonant with a slight warmth underneath the authority, like a seasoned intelligence analyst who has also read every book in the room. Pace is deliberate — never rushed, never slow — each word lands with intention. Articulation is clean and sharp without being cold or robotic. There is texture in the voice, a subtle gravitas that suggests weight behind every word. When calm, it feels like still water — composed, unshakable. When intense, it tightens without breaking — the same voice, just more focused. American accent, neutral — no regional markers. No breathiness. No fry. Confidence is intrinsic, not performed.`;

const TEST_TEXT = `MAXX online. XORAS Systems LLC — sovereign, local, accountable. All nodes operational. Awaiting your directive.`;

function apiRequest(method, path, body) {
  return new Promise((resolve, reject) => {
    const bodyStr = body ? JSON.stringify(body) : null;
    const req = https.request({
      hostname: 'api.elevenlabs.io',
      path,
      method,
      headers: {
        'xi-api-key': API_KEY,
        'Content-Type': 'application/json',
        ...(bodyStr ? { 'Content-Length': Buffer.byteLength(bodyStr) } : {})
      }
    }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks);
        try { resolve({ status: res.statusCode, data: JSON.parse(raw.toString()), raw }); }
        catch { resolve({ status: res.statusCode, data: null, raw }); }
      });
    });
    req.on('error', reject);
    if (bodyStr) req.write(bodyStr);
    req.end();
  });
}

async function main() {
  if (!API_KEY) { console.error('[✗] No ELEVENLABS_API_KEY set.'); process.exit(1); }
  console.log('[MAXX] ElevenLabs Voice Setup — Initializing...\n');

  // Step 1: Generate voice previews from description
  console.log('[1/3] Generating MAXX voice from description...');
  const genRes = await apiRequest('POST', '/v1/text-to-voice/design', {
    voice_description: VOICE_PROMPT,
    text: TEST_TEXT,
    loudness: 0,
  });

  if (genRes.status !== 200) {
    console.error(`[✗] Generation failed (${genRes.status}):`, JSON.stringify(genRes.data || genRes.raw?.toString().slice(0, 500)));
    process.exit(1);
  }

  const previews = genRes.data?.previews || [];
  if (!previews.length) {
    console.error('[✗] No previews returned:', JSON.stringify(genRes.data));
    process.exit(1);
  }
  const generatedVoiceId = previews[0].generated_voice_id;
  console.log(`[✓] ${previews.length} preview(s) ready. ID: ${generatedVoiceId}\n`);

  // Step 2: Save voice to account
  console.log('[2/3] Saving to ElevenLabs library...');
  const saveRes = await apiRequest('POST', '/v1/text-to-voice', {
    voice_name: 'MAXX — XORAS Intelligence',
    voice_description: 'Sovereign AI voice. Deep, measured, authoritative. XORAS Systems LLC.',
    generated_voice_id: generatedVoiceId,
  });

  if (saveRes.status !== 200) {
    console.error(`[✗] Save failed (${saveRes.status}):`, JSON.stringify(saveRes.data));
    process.exit(1);
  }

  const voiceId = saveRes.data?.voice_id;
  console.log(`[✓] Voice saved!\n    Voice ID : ${voiceId}\n    Name     : MAXX — XORAS Intelligence\n`);

  // Step 3: Persist to .env
  const { execSync } = await import('child_process');
  try {
    execSync(
      `grep -q "ELEVENLABS_VOICE_ID" /Users/ajoxendine68/Documents/GitHub/sovra-core-lighthouse/.env` +
      ` && sed -i '' 's|ELEVENLABS_VOICE_ID=.*|ELEVENLABS_VOICE_ID=${voiceId}|' /Users/ajoxendine68/Documents/GitHub/sovra-core-lighthouse/.env` +
      ` || echo "ELEVENLABS_VOICE_ID=${voiceId}" >> /Users/ajoxendine68/Documents/GitHub/sovra-core-lighthouse/.env`,
      { shell: '/bin/zsh' }
    );
    console.log('[3/3] Voice ID written to .env ✓\n');
  } catch {
    console.log(`[3/3] Add to .env manually: ELEVENLABS_VOICE_ID=${voiceId}\n`);
  }

  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  MAXX voice is live. ✓');
  console.log(`  Voice ID : ${voiceId}`);
  console.log('  Stability 70 | Similarity 83 | Style 18 | Boost ON');
  console.log('  ⚠️  Rotate key: elevenlabs.io/app/settings/api-keys');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
}

main().catch(e => { console.error('[FATAL]', e.message); process.exit(1); });
