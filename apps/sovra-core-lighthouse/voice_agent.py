import os
import queue
from dotenv import load_dotenv
from deepgram import DeepgramClient, LiveOptions, LiveTranscriptionEvents
import pyaudio
import asyncio
import websockets
import threading
from tool_engine import parse_and_execute
from rag_engine import search_codebase

connected_clients = set()

async def ws_handler(websocket, *args, **kwargs):
    connected_clients.add(websocket)
    try:
        async for message in websocket:
            pass
    except Exception:
        pass
    finally:
        connected_clients.remove(websocket)

async def main_ws():
    async with websockets.serve(ws_handler, "localhost", 8765):
        await asyncio.Future()  # run forever

def start_ws_server(loop):
    asyncio.set_event_loop(loop)
    loop.run_until_complete(main_ws())

ws_loop = asyncio.new_event_loop()
ws_thread = threading.Thread(target=start_ws_server, args=(ws_loop,), daemon=True)
ws_thread.start()

def broadcast_telemetry(data):
    if not connected_clients:
        return
    msg = json.dumps(data)
    async def send_all():
        coros = [client.send(msg) for client in list(connected_clients)]
        if coros:
            await asyncio.gather(*coros, return_exceptions=True)
    asyncio.run_coroutine_threadsafe(send_all(), ws_loop)

load_dotenv()

DEEPGRAM_API_KEY = os.getenv("DEEPGRAM_API_KEY")
CARTESIA_API_KEY = os.getenv("CARTESIA_API_KEY")

cartesia = Cartesia(api_key=CARTESIA_API_KEY)
VOICE_ID = "a0e99841-438c-4a64-b679-ae501e7d6091" 

FORMAT = pyaudio.paInt16
CHANNELS = 1
RATE = 16000
CHUNK = 8000

print("[SYSTEM] Loading Sovereign Brain (Hermes 8B + Maxx LoRA)...")
hermes_model, hermes_tokenizer = load("mlx-community/Hermes-3-Llama-3.1-8B-4bit", adapter_path="adapters")
print("[SYSTEM] Brain loaded. 100% Local.")

audio = pyaudio.PyAudio()
transcription_queue = queue.Queue()

deepgram = DeepgramClient(DEEPGRAM_API_KEY)
dg_connection = deepgram.listen.websocket.v("1")

def on_message(self, result, **kwargs):
    sentence = result.channel.alternatives[0].transcript
    if len(sentence) > 0 and result.is_final:
        transcription_queue.put(sentence)

def on_error(self, error, **kwargs):
    print(f"[ERROR] {error}")

dg_connection.on(LiveTranscriptionEvents.Transcript, on_message)
dg_connection.on(LiveTranscriptionEvents.Error, on_error)

options = LiveOptions(model="nova-2", language="en", smart_format=True, endpointing=3000, encoding="linear16", channels=1, sample_rate=16000)

print("[SYSTEM] Connecting to Deepgram WebSocket...")
if not dg_connection.start(options):
    print("Failed to start Deepgram connection")
    exit()

print("[SYSTEM] Connected. Pipeline is LIVE. Speak now.")

is_listening = True

def mic_callback(in_data, frame_count, time_info, status):
    if is_listening:
        dg_connection.send(in_data)
    else:
        dg_connection.send(b'\x00' * len(in_data))
    return (in_data, pyaudio.paContinue)

stream = audio.open(format=FORMAT, channels=CHANNELS, rate=RATE, input=True, frames_per_buffer=CHUNK, stream_callback=mic_callback)
stream.start_stream()

try:
    while True:
        sentence = transcription_queue.get()
        print(f"[USER] {sentence}")
        broadcast_telemetry({"type": "transcript", "speaker": "USER", "text": sentence})
        
        # Ignore new text while processing
        is_listening = False
        
        print("[SYSTEM] Reflex Router analyzing intent...")
        rag_context = search_codebase(sentence)
        
        prompt = f"""<|im_start|>system
You are Maxx, a senior engineer. You have full local sovereignty. 
Use `<TOOL_CALL>command</TOOL_CALL>` to run bash commands if the user asks you to do something.
Use `<SEARCH_WEB>query</SEARCH_WEB>` to search the global internet if needed.
Otherwise, respond sharply and bluntly based on the conversation and context below.
{rag_context}
<|im_end|>
<|im_start|>user
{sentence}<|im_end|>
<|im_start|>assistant
"""
        print("[SYSTEM] Routing to Sovereign LoRA...")
        local_resp = generate(hermes_model, hermes_tokenizer, prompt=prompt, max_tokens=250)
        final_text = local_resp.strip()
        
        print(f"[MAXX (LOCAL)] {final_text}")
        
        # Check for tool execution commands
        did_execute, tool_output = parse_and_execute(final_text)
        if did_execute:
            print(f"[SYSTEM] Tool Executed. Output: {tool_output}")
            final_text = f"Executed. The output was: {tool_output[:100]}..."

        # Speak the final response
        audio_stream = cartesia.tts.sse(
            model_id="sonic-3.5",
            transcript=final_text,
            voice={"mode": "id", "id": VOICE_ID},
            output_format={"container": "raw", "encoding": "pcm_s16le", "sample_rate": 16000}
        )
        
        out_stream = audio.open(format=FORMAT, channels=CHANNELS, rate=RATE, output=True)
        for event in audio_stream:
            if hasattr(event, "audio") and event.audio:
                out_stream.write(event.audio)
        out_stream.stop_stream()
        out_stream.close()
        
        # Empty the queue of any stale transcripts that arrived while generating
        while not transcription_queue.empty():
            transcription_queue.get()
            
        print("\n[SYSTEM] Listening again...")
        is_listening = True
except KeyboardInterrupt:
    pass
finally:
    stream.stop_stream()
    stream.close()
    dg_connection.finish()
