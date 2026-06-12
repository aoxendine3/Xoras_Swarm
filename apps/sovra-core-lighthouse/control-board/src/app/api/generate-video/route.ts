import { NextResponse } from 'next/server';
import { exec } from 'child_process';
import path from 'path';

export async function POST() {
  try {
    const rootPath = path.resolve(process.cwd(), '..');
    
    // Stitch genesis_audio.mp3 and cave_of_treasures.png
    const audioPath = path.join(rootPath, 'genesis_audio.mp3');
    const imagePath = path.join(rootPath, 'cave_of_treasures.png');
    const outputPath = path.join(rootPath, 'genesis_lore_v2.mp4');

    const cmd = `ffmpeg -y -loop 1 -i "${imagePath}" -i "${audioPath}" -vf "zoompan=z='min(zoom+0.0005,1.5)':d=duration:s=1920x1080:fps=30" -c:v libx264 -tune stillimage -c:a aac -b:a 192k -pix_fmt yuv420p -shortest "${outputPath}"`;

    return new Promise((resolve) => {
      exec(cmd, (error, stdout, stderr) => {
        if (error) {
          console.error(`exec error: ${error}`);
          return resolve(NextResponse.json({ success: false, error: error.message }, { status: 500 }));
        }
        resolve(NextResponse.json({ success: true, message: 'Video stitched successfully' }));
      });
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
