import os
import json
import numpy as np

class AdapterRegistry:
    def __init__(self, index_path='tests/sovereign_eval/calibration/adapter_store/'):
        self.index_path = index_path
        os.makedirs(self.index_path, exist_ok=True)
        self.db_file = os.path.join(self.index_path, 'registry.json')
        self.adapters = self.load()

    def register(self, entity_name: str, domain: str, adapter_weights: dict, embedding: list):
        adapter_id = f"{domain}_{entity_name.replace(' ', '_').lower()}"
        self.adapters[adapter_id] = {
            "entity": entity_name,
            "domain": domain,
            "weights": adapter_weights,
            "embedding": embedding
        }
        self.save()
        return adapter_id

    def lookup(self, query_embedding: list, threshold: float = 0.82):
        if not self.adapters: return None
        q_vec = np.array(query_embedding)
        best_sim = -1
        best_adapter = None
        for a_id, data in self.adapters.items():
            emb = np.array(data["embedding"])
            sim = np.dot(q_vec, emb) / (np.linalg.norm(q_vec) * np.linalg.norm(emb))
            if sim > best_sim:
                best_sim = sim
                best_adapter = data
        if best_sim >= threshold:
            return best_adapter
        return None

    def should_reconsolidate(self, query_embedding: list, threshold: float = 0.85):
        best = self.lookup(query_embedding, threshold)
        if best:
            return True, f"{best['domain']}_{best['entity'].replace(' ', '_').lower()}"
        return False, None

    def merge_adapters(self, adapter_id_a: str, adapter_id_b: str):
        pass # TIES merge logic omitted for mock

    def save(self):
        with open(self.db_file, 'w') as f:
            json.dump(self.adapters, f, indent=2)

    def load(self):
        if os.path.exists(self.db_file):
            with open(self.db_file, 'r') as f:
                return json.load(f)
        return {}

    def stats(self):
        return {
            "count": len(self.adapters),
            "domains": list(set([a["domain"] for a in self.adapters.values()]))
        }

if __name__ == '__main__':
    reg = AdapterRegistry()
    test_emb = np.random.rand(128).tolist()
    reg.register("Test Entity", "finance", {"w": 1}, test_emb)
    print("Registry stats:", reg.stats())
