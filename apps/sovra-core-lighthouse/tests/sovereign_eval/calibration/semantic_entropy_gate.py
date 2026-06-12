import math

class SemanticEntropyGate:
    def __init__(self):
        pass

    def _cluster_samples(self, samples: list) -> dict:
        # Group identical strings as a mock for semantic equivalence
        clusters = {}
        for s in samples:
            clusters[s] = clusters.get(s, 0) + 1
        return clusters

    def compute_entropy(self, query: str, answer_samples: list) -> dict:
        if not answer_samples:
            return {"entropy": 0.0, "n_clusters": 0, "risk_level": "UNKNOWN"}
            
        clusters = self._cluster_samples(answer_samples)
        total = len(answer_samples)
        
        entropy = 0.0
        for count in clusters.values():
            p = count / total
            entropy -= p * math.log(p)
            
        if entropy < 0.5:
            risk = "LOW"
        elif entropy <= 1.2:
            risk = "MEDIUM"
        else:
            risk = "HIGH"
            
        return {
            "entropy": round(entropy, 4),
            "n_clusters": len(clusters),
            "risk_level": risk
        }

if __name__ == '__main__':
    gate = SemanticEntropyGate()
    
    # Low entropy test (all agree)
    res_low = gate.compute_entropy("Q1", ["A", "A", "A", "A"])
    print("Low entropy:", res_low)
    
    # Medium entropy test (some disagreement)
    res_med = gate.compute_entropy("Q2", ["A", "A", "B", "A"])
    print("Medium entropy:", res_med)
    
    # High entropy test (wide disagreement)
    res_high = gate.compute_entropy("Q3", ["A", "B", "C", "D"])
    print("High entropy:", res_high)
