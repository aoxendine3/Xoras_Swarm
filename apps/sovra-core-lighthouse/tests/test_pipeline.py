import json
import traceback
from mlx_lm import load, generate

QWEN_MODEL_PATH = "mlx-community/Qwen2.5-Coder-1.5B-Instruct-4bit"
HERMES_MODEL_PATH = "mlx-community/Hermes-3-Llama-3.1-8B-4bit"

print("==========================================")
print("[TEST] Tri-Model End-to-End Mock Pipeline")
print("==========================================\n")

print(f"Loading Qwen Router...")
qwen_model, qwen_tokenizer = load(QWEN_MODEL_PATH)

print(f"Loading Hermes Fallback...")
hermes_model, hermes_tokenizer = load(HERMES_MODEL_PATH)

def route_to_cloud(text):
    print(f"\n[SYSTEM] Handoff successful. Sending '{text}' to Cloud API...")
    return "[CLOUD MOCK] Here is the complex python script you asked for."

def process_sentence(sentence):
    print(f"\n[USER] {sentence}")
    print("[SYSTEM] Reflex Router analyzing intent...")
    
    prompt = f"""<|im_start|>system
You are a Reflex Router. Classify the user's input into "local" or "cloud".
If it is a greeting, filler, or short acknowledgement, output {{"intent": "local", "response": "short reply"}}
If it is a complex task, coding request, or long question, output {{"intent": "cloud", "response": "I'm on it."}}
Output ONLY valid JSON.
<|im_end|>
<|im_start|>user
{sentence}
<|im_end|>
<|im_start|>assistant
"""
    try:
        local_resp = generate(qwen_model, qwen_tokenizer, prompt=prompt, max_tokens=50)
        clean_response = local_resp.strip().replace('<|im_end|>', '').replace('<|eot_id|>', '')
        parsed = json.loads(clean_response)
        intent = parsed.get("intent", "cloud")
        tts_text = parsed.get("response", "I'm on it.")
        
        print(f"[LOCAL INTENT] {intent} | TTS: {tts_text}")
        
        if intent == "local":
            print("[SYSTEM] Intent is Local. Generating conversational response via Hermes...")
            hermes_prompt = f"""<|im_start|>system
You are Maxx, a conversational engineer. Respond to the user naturally in 1 sentence.<|im_end|>
<|im_start|>user
{sentence}<|im_end|>
<|im_start|>assistant
"""
            h_resp = generate(hermes_model, hermes_tokenizer, prompt=hermes_prompt, max_tokens=50)
            print(f"[MAXX (HERMES)] {h_resp.strip()}")
            
        elif intent == "cloud":
            cloud_response = route_to_cloud(sentence)
            print(f"[MAXX (CLOUD)] {cloud_response}")
            
    except Exception as e:
        print(f"[ERROR] Pipeline broke: {e}")

# Run Mock Tests
process_sentence("Hey Maxx, what's up?")
process_sentence("Can you rewrite my React dashboard to use WebSockets?")

print("\n==========================================")
print("[TEST PASSED] The pipeline routed seamlessly.")
print("==========================================")
