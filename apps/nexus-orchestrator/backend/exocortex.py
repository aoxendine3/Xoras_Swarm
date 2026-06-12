import math
from collections import Counter

class Exocortex:
    def __init__(self):
        self.memories = [] # List of text strings

    def store_memory(self, text):
        """Stores the memory in the local vector-less index."""
        self.memories.append(text)
        print(f"[EXOCORTEX] Stored memory: {text[:50]}...")
        return True

    def _get_term_frequencies(self, text):
        words = text.lower().replace('.', '').replace(',', '').split()
        return Counter(words)

    def retrieve_context(self, query, top_k=1):
        """Finds the most relevant memory using cosine similarity of TF (Term Frequency)."""
        if not self.memories:
            return []
            
        query_tf = self._get_term_frequencies(query)
        if not query_tf:
            return []

        similarities = []
        for memory in self.memories:
            mem_tf = self._get_term_frequencies(memory)
            
            # Simple dot product of term frequencies
            dot_product = sum(query_tf[term] * mem_tf.get(term, 0) for term in query_tf)
            
            # Magnitudes
            norm_q = math.sqrt(sum(v**2 for v in query_tf.values()))
            norm_m = math.sqrt(sum(v**2 for v in mem_tf.values()))
            
            sim = dot_product / (norm_q * norm_m) if norm_q and norm_m else 0
            similarities.append(sim)
            
        # Get top_k indices
        top_indices = sorted(range(len(similarities)), key=lambda i: similarities[i], reverse=True)[:top_k]
        
        results = []
        for idx in top_indices:
            results.append({
                "memory": self.memories[idx],
                "score": float(similarities[idx])
            })
            
        return results

if __name__ == "__main__":
    print("Initializing Exocortex...")
    exo = Exocortex()
    
    print("Storing facts...")
    exo.store_memory("The system firewall whitelist must include 127.0.0.1 and 192.168.0.0/16.")
    exo.store_memory("Catastrophic forgetting occurs when a neural network overwrites old weights with new data.")
    exo.store_memory("The USB drive is mounted at /Volumes/XORAS_BOOST.")
    
    query = "Where is the external cache located?"
    print(f"\nQuerying: '{query}'")
    
    results = exo.retrieve_context(query, top_k=1)
    for r in results:
        print(f" -> MATCH (Score: {r['score']:.3f}): {r['memory']}")
