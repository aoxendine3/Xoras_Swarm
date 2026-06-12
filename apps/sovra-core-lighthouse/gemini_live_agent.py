import asyncio
import websockets
import json
import os
import pyaudio
from dotenv import load_dotenv

load_dotenv()
API_KEY = os.getenv("GOOGLE_CLOUD_API_KEY")
HOST = "generativelanguage.googleapis.com"
WS_URL = f"wss://{HOST}/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key={API_KEY}"

FORMAT = pyaudio.paInt16
CHANNELS = 1
RATE = 16000
CHUNK = 512

audio = pyaudio.PyAudio()

async def audio_player(ws):
    out_stream = audio.open(format=FORMAT, channels=CHANNELS, rate=RATE, output=True)
    try:
        async for message in ws:
            if isinstance(message, str):
                data = json.loads(message)
                if "serverContent" in data:
                    model_turn = data["serverContent"].get("modelTurn")
                    if model_turn:
                        for part in model_turn.get("parts", []):
                            if "inlineData" in part:
                                import base64
                                audio_bytes = base64.b64decode(part["inlineData"]["data"])
                                out_stream.write(audio_bytes)
    except websockets.exceptions.ConnectionClosed:
        pass
    finally:
        out_stream.stop_stream()
        out_stream.close()

async def audio_recorder(ws):
    in_stream = audio.open(format=FORMAT, channels=CHANNELS, rate=RATE, input=True, frames_per_buffer=CHUNK)
    try:
        while True:
            data = in_stream.read(CHUNK, exception_on_overflow=False)
            import base64
            b64_data = base64.b64encode(data).decode("utf-8")
            msg = {
                "realtimeInput": {
                    "mediaChunks": [{
                        "mimeType": "audio/pcm;rate=16000",
                        "data": b64_data
                    }]
                }
            }
            await ws.send(json.dumps(msg))
            await asyncio.sleep(0.01)
    except Exception as e:
        print(f"Recording stopped: {e}")
    finally:
        in_stream.stop_stream()
        in_stream.close()

async def main():
    print("[SYSTEM] Connecting to Gemini Multimodal Live API...")
    async with websockets.connect(WS_URL) as ws:
        # Send initial setup
        setup_msg = {
            "setup": {
                "model": "models/gemini-3.1-flash-live-preview",
                "generation_config": {
                    "response_modalities": ["AUDIO"]
                },
                "systemInstruction": {
                    "parts": [{"text": "You are Maxx, a senior software engineer pair-programming on an Apple Silicon Mac. You are blunt, sharp, and confident. Zero AI platitudes. Respond naturally as a human engineer."}]
                }
            }
        }
        await ws.send(json.dumps(setup_msg))
        print("[SYSTEM] Connected. Native Audio-to-Audio streaming is LIVE.")
        
        # Run recorder and player concurrently
        await asyncio.gather(
            audio_recorder(ws),
            audio_player(ws)
        )

if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        print("\n[SYSTEM] Terminating Gemini Live Connection.")
        audio.terminate()
