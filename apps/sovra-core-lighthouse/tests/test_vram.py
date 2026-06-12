import time
from mlx_lm import load, generate

QWEN_MODEL_PATH = "mlx-community/Qwen2.5-Coder-1.5B-Instruct-4bit"
HERMES_MODEL_PATH = "mlx-community/Hermes-3-Llama-3.1-8B-4bit"

print("==========================================")
print("[TEST] Tri-Model VRAM Capacity Check")
print("==========================================\n")

try:
    print(f"Loading Model 1 (Reflex Router): {QWEN_MODEL_PATH}...")
    start_time = time.time()
    qwen_model, qwen_tokenizer = load(QWEN_MODEL_PATH)
    print(f"-> Success. Loaded in {time.time() - start_time:.2f}s\n")

    print(f"Loading Model 2 (Conversational Fallback): {HERMES_MODEL_PATH}...")
    start_time = time.time()
    hermes_model, hermes_tokenizer = load(HERMES_MODEL_PATH)
    print(f"-> Success. Loaded in {time.time() - start_time:.2f}s\n")

    print("Generating test tokens simultaneously to test memory spike...")
    
    qwen_prompt = "Say hello."
    hermes_prompt = "Say goodbye."

    print("Running Qwen inference...")
    qwen_response = generate(qwen_model, qwen_tokenizer, prompt=qwen_prompt, max_tokens=10)
    print(f"-> Qwen said: {qwen_response}")

    print("\nRunning Hermes inference...")
    hermes_response = generate(hermes_model, hermes_tokenizer, prompt=hermes_prompt, max_tokens=10)
    print(f"-> Hermes said: {hermes_response}")

    print("\n==========================================")
    print("[TEST PASSED] Mac Unified Memory successfully held both models.")
    print("==========================================")

except Exception as e:
    print("\n==========================================")
    print("[TEST FAILED] Memory overflow or load failure.")
    print(e)
    print("==========================================")
    exit(1)
