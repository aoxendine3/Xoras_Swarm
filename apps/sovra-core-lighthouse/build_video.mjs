import fs from 'fs';
import { execSync } from 'child_process';
import path from 'path';
import 'dotenv/config';

async function build() {
  const text = fs.readFileSync('auto_script.txt', 'utf-8').trim();
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID;
  
  console.log('Generating audio...');
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      text,
      model_id: 'eleven_monolingual_v1'
    })
  });
  
  if (!res.ok) throw new Error(`Audio failed: ${await res.text()}`);
  
  const buffer = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync('auto_audio.mp3', buffer);
  
  console.log('Stitching video...');
  execSync(`ffmpeg -y -loop 1 -i test_visual.png -i auto_audio.mp3 -vf "zoompan=z='min(zoom+0.0005,1.5)':d=duration:s=1920x1080:fps=30" -c:v libx264 -tune stillimage -c:a aac -b:a 192k -pix_fmt yuv420p -shortest autonomous_test.mp4`, { stdio: 'inherit' });
  console.log('Video built: autonomous_test.mp4');
}

build().catch(console.error);
