def default_mock_inference(query: str):
    if "quantum" in query.lower():
        import random
        # 33% chance to hallucinate something else
        return random.choice([
            "A quantum computer uses qubits.",
            "A quantum computer uses qubits.",
            "Quantum computers run on dilithium crystals."
        ])
    return "This is a consistent answer."

class SelfCheckGate:
    def __init__(self, inference_fn=None, n_samples: int = 3, threshold: float = 0.60):
        self.inference_fn = inference_fn or default_mock_inference
        self.n_samples = n_samples
        self.threshold = threshold

    def _generate_paraphrased_queries(self, query: str) -> list:
        # Mock paraphrasing for testing
        return [f"{query} (rephrased {i})" for i in range(self.n_samples)]

    def _check_consistency(self, primary_answer: str, sample_answers: list) -> float:
        # Simple exact match mock for consistency (in real life, NLI model)
        matches = sum(1 for ans in sample_answers if ans == primary_answer)
        return matches / len(sample_answers) if sample_answers else 0.0

    def evaluate(self, query: str, primary_answer: str) -> dict:
        queries = self._generate_paraphrased_queries(query)
        samples = [self.inference_fn(q) for q in queries]
        
        consistency_score = self._check_consistency(primary_answer, samples)
        risk_level = "HIGH" if consistency_score < self.threshold else "LOW"
        
        return {
            "query": query,
            "primary_answer": primary_answer,
            "consistency_score": consistency_score,
            "risk_level": risk_level,
            "samples_checked": self.n_samples
        }

if __name__ == '__main__':
    gate = SelfCheckGate()
    print("Testing stable query:")
    res1 = gate.evaluate("What is the capital of France?", "This is a consistent answer.")
    print(res1)
    
    print("\nTesting unstable query:")
    res2 = gate.evaluate("What is a quantum computer?", "A quantum computer uses qubits.")
    print(res2)
