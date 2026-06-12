'use client';

import { useState } from 'react';

export default function ControlBoard() {
  const [script, setScript] = useState('To understand what happened between Genesis 1:1 and Genesis 1:2...');
  const [logs, setLogs] = useState<string[]>(['[SYSTEM] Sovereign Apex Control Board Online']);
  const [loading, setLoading] = useState(false);

  const log = (msg: string) => setLogs(prev => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);

  const generateAudio = async () => {
    setLoading(true);
    log('Initiating neural audio synthesis...');
    try {
      const res = await fetch('/api/generate-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: script })
      });
      const data = await res.json();
      if (data.success) {
        log('Audio successfully synthesized and saved.');
      } else {
        log(`Error: ${data.error}`);
      }
    } catch (e) {
      log('Failed to reach audio endpoint.');
    }
    setLoading(false);
  };

  const generateVideo = async () => {
    setLoading(true);
    log('Initiating FFmpeg stitching daemon...');
    try {
      const res = await fetch('/api/generate-video', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        log('Video successfully stitched and saved to root directory.');
      } else {
        log(`Error: ${data.error}`);
      }
    } catch (e) {
      log('Failed to reach video endpoint.');
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-300 p-8 font-mono">
      <div className="max-w-4xl mx-auto space-y-8">
        
        <header className="border-b border-neutral-800 pb-4">
          <h1 className="text-3xl font-bold text-white tracking-tighter">Sovereign Apex Engine</h1>
          <p className="text-neutral-500 text-sm mt-1">Autonomous Media Orchestration</p>
        </header>

        <main className="grid grid-cols-1 md:grid-cols-2 gap-8">
          
          {/* Controls */}
          <div className="space-y-6">
            <div className="space-y-2">
              <label className="text-xs uppercase text-neutral-500 font-semibold tracking-widest">Neural Script Payload</label>
              <textarea 
                className="w-full h-64 bg-neutral-900 border border-neutral-800 rounded-md p-4 text-sm focus:outline-none focus:border-neutral-600 transition-colors"
                value={script}
                onChange={(e) => setScript(e.target.value)}
              />
            </div>
            
            <div className="flex gap-4">
              <button 
                onClick={generateAudio}
                disabled={loading}
                className="flex-1 bg-white text-black py-3 rounded text-sm font-bold hover:bg-neutral-200 disabled:opacity-50 transition-all"
              >
                Synthesize Audio
              </button>
              <button 
                onClick={generateVideo}
                disabled={loading}
                className="flex-1 bg-neutral-800 text-white py-3 rounded text-sm font-bold border border-neutral-700 hover:bg-neutral-700 disabled:opacity-50 transition-all"
              >
                Render Video
              </button>
            </div>
          </div>

          {/* Console */}
          <div className="space-y-2 flex flex-col">
            <label className="text-xs uppercase text-neutral-500 font-semibold tracking-widest">Terminal Output</label>
            <div className="flex-1 bg-black border border-neutral-800 rounded-md p-4 overflow-y-auto min-h-[300px]">
              {logs.map((l, i) => (
                <div key={i} className="text-xs text-green-500 mb-1 font-mono">{l}</div>
              ))}
            </div>
          </div>

        </main>
      </div>
    </div>
  );
}
