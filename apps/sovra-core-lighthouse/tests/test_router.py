import json
import traceback
from mlx_lm import load, generate

QWEN_MODEL_PATH = "mlx-community/Qwen2.5-Coder-1.5B-Instruct-4bit"

print("==========================================")
print("[TEST] Reflex Router Intent Accuracy")
print("==========================================\n")

print(f"Loading {QWEN_MODEL_PATH}...")
try:
    model, tokenizer = load(QWEN_MODEL_PATH)
except Exception as e:
    print(f"[ERROR] Failed to load model: {e}")
    exit(1)

test_strings = [
    ("Hey Max", "local"),
    ("Are you there?", "local"),
    ("Write a python script to scan my network", "cloud"),
    ("Yeah sounds good", "local"),
    ("I need you to pull down the database schema and refactor the auth system.", "cloud")
]

passed = 0

for text, expected in test_strings:
    prompt = f"""<|im_start|>system
You are a Reflex Router. Classify the user's input into "local" or "cloud".
If it is a greeting, filler, or short acknowledgement, output {{"intent": "local", "response": "short reply"}}
If it is a complex task, coding request, or long question, output {{"intent": "cloud", "response": "I'm on it."}}
Output ONLY valid JSON. Nothing else.
<|im_end|>
<|im_start|>user
{text}
<|im_end|>
<|im_start|>assistant
"""
    try:
        response = generate(model, tokenizer, prompt=prompt, max_tokens=50)
        # Strip generation tokens before parsing
        clean_response = response.strip().replace('<|im_end|>', '').replace('<|eot_id|>', '')
        parsed = json.loads(clean_response)
        actual_intent = parsed.get("intent", "cloud")
        
        if actual_intent == expected:
            print(f"[PASS] Text: '{text}' -> Intent: {actual_intent}")
            passed += 1
        else:
            print(f"[FAIL] Text: '{text}' -> Expected: {expected}, Got: {actual_intent}. Raw: {response}")
    except Exception as e:
        print(f"[FAIL] JSON Parse Error on '{text}': {e}. Raw: {response}")

print("\n==========================================")
if passed == len(test_strings):
    print("[TEST PASSED] Router perfectly classified all intents.")
else:
    print(f"[TEST FAILED] Router scored {passed}/{len(test_strings)}")
    exit(1)
print("==========================================")
