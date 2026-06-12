import os
from dotenv import load_dotenv
from cartesia import Cartesia
from mlx_lm import load, generate
import pyaudio

load_dotenv()

CARTESIA_API_KEY = os.getenv("CARTESIA_API_KEY")
cartesia = Cartesia(api_key=CARTESIA_API_KEY)
VOICE_ID = "a0e99841-438c-4a64-b679-ae501e7d6091" 

FORMAT = pyaudio.paInt16
CHANNELS = 1
RATE = 16000

print("[SANDBOX] Loading Uncensored MLX Hermes-3 Brain...")
model, tokenizer = load('mlx-community/Hermes-3-Llama-3.1-8B-4bit')
print("[SANDBOX] Brain loaded.")

audio = pyaudio.PyAudio()

# Context Memory Array
conversation_history = [
    {
        "role": "system", 
        "content": "You are Maxx, a senior software engineer pair-programming with the user on an Apple Silicon Mac. You speak naturally, concisely, and directly, exactly like a human engineer would. You are sharp and confident. Never use bullet points, never offer generic troubleshooting steps, and never ask formatting questions. Just respond to the user's immediate thought with a single, highly conversational sentence. Zero AI platitudes. Zero corporate speak. Keep responses to a maximum of two sentences. You are testing the voice engine pipeline right now."
    }
]

print("\n--- THE ULTIMATE PROVING GROUND ---")
print("Type your message to test context memory and tone. Type 'exit' to quit.\n")

try:
    while True:
        sentence = input("USER: ")
        if sentence.lower() == 'exit':
            break
            
        # Append user input to history
        conversation_history.append({"role": "user", "content": sentence})
        
        # Limit history to last 10 messages (plus system prompt) to prevent memory overflow
        if len(conversation_history) > 11:
            conversation_history = [conversation_history[0]] + conversation_history[-10:]
        
        prompt = tokenizer.apply_chat_template(conversation_history, tokenize=False, add_generation_prompt=True)
        
        print("[SANDBOX] Thinking...")
        response = generate(model, tokenizer, prompt=prompt, max_tokens=150)
        print(f"[MAXX] {response}\n")
        
        # Append AI response to history
        conversation_history.append({"role": "assistant", "content": response})
        
        # Play the audio through Cartesia to verify the tone
        audio_stream = cartesia.tts.sse(
            model_id="sonic-3.5",
            transcript=response,
            voice={"mode": "id", "id": VOICE_ID},
            output_format={
                "container": "raw",
                "encoding": "pcm_s16le",
                "sample_rate": 16000
            }
        )
        
        out_stream = audio.open(format=FORMAT, channels=CHANNELS, rate=RATE, output=True)
        for event in audio_stream:
            if hasattr(event, "audio") and event.audio:
                out_stream.write(event.audio)
        out_stream.stop_stream()
        out_stream.close()

except KeyboardInterrupt:
    pass
finally:
    audio.terminate()
    print("\n[SANDBOX] Terminated.")
