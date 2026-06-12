import requests

OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL_NAME = "dolphin-llama3:latest"

def query_llm(prompt, system=""):
    payload = {
        "model": MODEL_NAME,
        "prompt": prompt,
        "system": system,
        "stream": False,
        "options": {"temperature": 0.5}
    }
    try:
        response = requests.post(OLLAMA_URL, json=payload, timeout=60)
        return response.json().get("response", "").strip()
    except Exception as e:
        print(f"[!] Error: {e}")
        return ""

def debate_loop(problem, max_rounds=3):
    print(f"\n[DEBATE CHAMBER] Initializing. Problem: {problem}")
    print("="*60)
    
    current_solution = query_llm(
        prompt=f"Problem: {problem}\nProvide a direct, logical solution.",
        system="You are the Generator. Propose a logical, step-by-step solution to the problem."
    )
    print(f"\n[GENERATOR - Round 1]:\n{current_solution}\n")
    
    for r in range(max_rounds):
        critic_prompt = f"Problem: {problem}\nProposed Solution:\n{current_solution}\nCritique this solution. Find any logical flaws, math errors, or missed edge cases. If it is perfect, respond with 'PERFECT'."
        critique = query_llm(prompt=critic_prompt, system="You are the Critic. You are brutal, precise, and logical. Attack the proposed solution.")
        
        print(f"[{'-'*20} CRITIC ROUND {r+1} {'-'*20}]")
        print(critique)
        
        if "PERFECT" in critique.upper() and len(critique) < 20:
            print("\n[!] Consensus Reached. The solution is verified.")
            break
            
        generator_prompt = f"Problem: {problem}\nYour previous solution:\n{current_solution}\nCritic's feedback:\n{critique}\n\nRevise your solution to address the critic's flaws. Provide the final, flawless solution."
        current_solution = query_llm(prompt=generator_prompt, system="You are the Generator. Fix your solution based on the critique.")
        
        print(f"\n[GENERATOR - Revision {r+1}]:\n{current_solution}\n")
        
    print("="*60)
    print("FINAL VERIFIED OUTPUT:")
    print(current_solution)

if __name__ == "__main__":
    test_problem = "A bat and a ball cost $1.10 in total. The bat costs $1.00 more than the ball. How much does the ball cost?"
    debate_loop(test_problem)
