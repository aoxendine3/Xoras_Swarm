import requests
import json
import math

OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL_NAME = "dolphin-llama3:latest"

def query_llm(prompt, system=""):
    payload = {
        "model": MODEL_NAME,
        "prompt": prompt,
        "system": system,
        "stream": False,
        "options": {"temperature": 0.7}
    }
    try:
        response = requests.post(OLLAMA_URL, json=payload, timeout=60)
        data = response.json()
        if "error" in data:
            print(f"[!] Ollama API Error: {data['error']}")
        res = data.get("response", "").strip()
        return res
    except Exception as e:
        print(f"[!] Error connecting to LLM: {e}")
        return ""

def generate_steps(problem, current_trace, num_steps=3):
    """Generates N possible next logical steps."""
    system_prompt = "You are an expert logical reasoner. Provide ONLY the next single logical step to solve the problem. Do not solve the whole problem. Keep it under 2 sentences."
    prompt = f"Problem: {problem}\nCurrent reasoning trace:\n{current_trace}\n\nWhat is one possible next logical step?"
    
    steps = []
    for _ in range(num_steps):
        # We rely on temperature to get diverse steps
        step = query_llm(prompt, system=system_prompt)
        if step and step not in steps:
            steps.append(step)
    if not steps:
        print("[!] Warning: generate_steps returned no candidates.")
    return steps

def evaluate_step(problem, current_trace, candidate_step):
    """Uses the LLM to score the validity of a step from 0.0 to 1.0."""
    system_prompt = "You are a strict logical verifier. Evaluate if the proposed next step is logically sound and moves closer to the solution. Respond with ONLY a single float number between 0.0 (completely wrong/useless) and 1.0 (perfectly logical and correct)."
    prompt = f"Problem: {problem}\nCurrent reasoning trace:\n{current_trace}\n\nProposed next step: {candidate_step}\n\nScore (0.0 to 1.0):"
    
    score_text = query_llm(prompt, system=system_prompt)
    try:
        # Extract the first float-like string
        import re
        match = re.search(r"0\.\d+|1\.0|0|1", score_text)
        if match:
            return float(match.group())
        return 0.1 # Default low score if parsing fails
    except:
        return 0.1

def check_if_solved(problem, current_trace):
    """Checks if the reasoning trace has arrived at the final answer."""
    system_prompt = "You are a verifier. Has the problem been completely solved in the reasoning trace? Respond ONLY with 'YES' or 'NO'."
    prompt = f"Problem: {problem}\nReasoning trace:\n{current_trace}\n\nIs it completely solved?"
    
    ans = query_llm(prompt, system=system_prompt)
    return "YES" in ans.upper()

def run_mcts_reasoning(problem, max_depth=10, beam_width=2):
    print(f"\n[MCTS ENGINE] Initializing Test-Time Compute for Problem: {problem}")
    print("="*60)
    
    current_trace = ""
    
    for depth in range(max_depth):
        print(f"\n[Depth {depth+1}] Expanding branches...")
        candidates = generate_steps(problem, current_trace, num_steps=beam_width)
        
        best_step = None
        best_score = -1.0
        
        for idx, step in enumerate(candidates):
            score = evaluate_step(problem, current_trace, step)
            print(f"  ├─ Branch {idx+1} Score: {score:.2f} | Step: {step[:60]}...")
            if score > best_score:
                best_score = score
                best_step = step
                
        if not best_step or best_score < 0.2:
            print("[!] MCTS Engine hit a dead end. Backtracking required (Not implemented in simple version). Aborting.")
            break
            
        print(f"  └─ Selected Best Path (Score {best_score}): {best_step}")
        current_trace += f"- {best_step}\n"
        
        if check_if_solved(problem, current_trace):
            print("\n[MCTS ENGINE] Solution Reached.")
            break

    print("="*60)
    print("FINAL REASONING TRACE:")
    print(current_trace)
    return current_trace

if __name__ == "__main__":
    test_problem = "I have a 5-liter jug and a 3-liter jug, and an unlimited supply of water. How do I measure exactly 4 liters?"
    run_mcts_reasoning(test_problem, max_depth=10, beam_width=3)
